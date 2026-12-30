"""
Herbi real-time analytics derived from the live plant graph, PSSI history
and environment sensor data.

Everything here is deterministic and computed from stored measurements:
- compute_stress_propagation(): weighted hop-by-hop spread from the weakest
  node across the actual skeleton graph.
- compute_growth_forecast(): PSSI trend regression + environment suitability
  based growth projection over N days.
"""
import math
from datetime import datetime, timezone


def _clamp(value, lo, hi):
    return max(lo, min(hi, value))


def _num(value, default=0.0):
    try:
        if value is None:
            return default
        return float(value)
    except (TypeError, ValueError):
        return default


def _round(value, digits=2):
    return round(float(value), digits)


def _graph_stats(graph):
    nodes = [n for n in (graph or {}).get("nodes", []) if isinstance(n, dict) and n.get("id")]
    edges = [e for e in (graph or {}).get("edges", []) if isinstance(e, dict)]
    node_map = {n["id"]: n for n in nodes}
    valid_edges = [e for e in edges if e.get("from") in node_map and e.get("to") in node_map]
    return nodes, edges, valid_edges, node_map


def _latest_environment(environment):
    """Return the latest value of each environment series as a dict."""
    latest = {}
    if isinstance(environment, dict):
        for key, values in environment.items():
            if isinstance(values, list) and values:
                latest[key] = values[-1]
    return latest


def environment_issues(environment, history=None):
    """Derive probable stress causes from the latest environment readings."""
    latest = _latest_environment(environment)
    issues = []

    soil = latest.get("soilMoisture")
    if soil is not None:
        if soil < 35:
            issues.append({
                "icon": "💧", "cause": "Water stress", "severity": "high" if soil < 25 else "medium",
                "detail": f"Soil moisture is low at {soil}% (ideal 35–70%).",
            })
        elif soil > 80:
            issues.append({
                "icon": "💧", "cause": "Overwatering risk", "severity": "medium",
                "detail": f"Soil moisture is very high at {soil}% (ideal 35–70%).",
            })

    temp = latest.get("temperature")
    if temp is not None:
        if temp > 32:
            issues.append({
                "icon": "🌡️", "cause": "Heat stress", "severity": "high" if temp > 36 else "medium",
                "detail": f"Temperature is high at {temp}°C (ideal 18–30°C).",
            })
        elif temp < 12:
            issues.append({
                "icon": "🥶", "cause": "Cold stress", "severity": "medium",
                "detail": f"Temperature is low at {temp}°C (ideal 18–30°C).",
            })

    humidity = latest.get("humidity")
    if humidity is not None:
        if humidity < 40:
            issues.append({
                "icon": "💨", "cause": "Low humidity", "severity": "medium",
                "detail": f"Humidity is low at {humidity}% (ideal 40–70%).",
            })

    light = latest.get("light")
    if light is not None and light < 400:
        issues.append({
            "icon": "☀️", "cause": "Light deficiency", "severity": "medium" if light < 250 else "low",
            "detail": f"Light level is low at {light} lux (ideal 400–1000).",
        })

    if history and len(history) >= 3:
        recent = [_num(r.get("pssi"), 0) for r in history[-6:] if isinstance(r, dict)]
        if len(recent) >= 3 and recent[-1] < recent[0] - 0.02:
            issues.append({
                "icon": "📉", "cause": "Declining structural stability", "severity": "medium",
                "detail": f"PSSI fell from {recent[0]:.2f} to {recent[-1]:.2f} over the last {len(recent)} readings.",
            })

    return issues, latest


def compute_stress_propagation(graph, environment=None, history=None, max_steps=8):
    """
    Simulate stress spread through the extracted plant skeleton graph.

    Starting at the least healthy node, stress spreads one hop per step.
    Weak edges (low structural integrity weight) transmit stress more
    readily, so intensity decays slower across weak connections.
    """
    nodes, _, valid_edges, node_map = _graph_stats(graph)
    if not nodes:
        return {
            "stress_propagation": [],
            "source": None,
            "source_label": None,
            "total_nodes": 0,
            "message": "No plant graph available. Process an image to compute stress propagation.",
            "computed_at": datetime.now(timezone.utc).isoformat(),
        }

    adj = {nid: [] for nid in node_map}
    for e in valid_edges:
        strength = _clamp(_num(e.get("weight"), 0.5), 0.05, 1.0)
        adj[e["from"]].append((e["to"], strength))
        adj[e["to"]].append((e["from"], strength))
    for nid in adj:
        adj[nid].sort(key=lambda item: (item[1], item[0]))  # weakest edges first

    # Origin: least healthy node (tie-break: lowest degree, then id for determinism)
    source = min(
        nodes,
        key=lambda n: (_num(n.get("health"), 1.0), len(adj[n["id"]]), n["id"]),
    )
    source_id = source["id"]
    source_health = _clamp(_num(source.get("health"), 1.0), 0.0, 1.0)

    visited = [source_id]
    frontier = [source_id]
    # Initial intensity scales with how unhealthy the source is
    intensity = _clamp(0.55 + (1.0 - source_health) * 0.5, 0.3, 0.98)

    steps = [{
        "step": 0,
        "source": source_id,
        "affected": [source_id],
        "newly_affected": [source_id],
        "intensity": _round(intensity),
        "hop": 0,
    }]

    hop = 1
    while frontier and len(visited) < len(nodes) and hop <= max_steps:
        next_frontier = []
        transmissions = []
        new_nodes = []
        for current in frontier:
            for neighbor, strength in adj.get(current, []):
                if neighbor in visited or neighbor in new_nodes:
                    continue
                new_nodes.append(neighbor)
                next_frontier.append(neighbor)
                # Weaker structural integrity => higher stress transmission
                transmissions.append(_clamp(1.08 - strength, 0.1, 1.0))
        if not new_nodes:
            break

        avg_transmission = sum(transmissions) / len(transmissions) if transmissions else 0.5
        # Frontier nodes with lower health are affected sooner in the step
        new_nodes.sort(key=lambda nid: (_num(node_map[nid].get("health"), 1.0), nid))
        visited.extend(new_nodes)
        intensity = _clamp(intensity * (0.52 + 0.42 * avg_transmission), 0.12, 0.95)

        steps.append({
            "step": hop,
            "source": source_id,
            "affected": list(visited),
            "newly_affected": new_nodes,
            "intensity": _round(intensity),
            "hop": hop,
        })
        frontier = next_frontier
        hop += 1

    issues, latest = environment_issues(environment, history)
    pssi = _clamp(_num(graph.get("pssi"), 0.0), 0.0, 1.0)
    if not issues:
        if pssi < 0.7:
            issues.append({
                "icon": "🪴", "cause": "Structural imbalance", "severity": "medium",
                "detail": f"Overall PSSI is {pssi:.2f}. Node health and branch integrity are uneven across the skeleton.",
            })
        else:
            issues.append({
                "icon": "✅", "cause": "No acute environmental trigger",
                "severity": "low",
                "detail": "Latest environment readings are within normal ranges; propagation is modelled from node health and edge integrity.",
            })

    confidence = _clamp(0.55 + 0.08 * len(issues) + (1.0 - pssi) * 0.25, 0.4, 0.95)
    weak_node = min(nodes, key=lambda n: (_num(n.get("health"), 1.0), n["id"]))
    reachable = len(visited)
    disconnected = len(nodes) - reachable

    return {
        "stress_propagation": steps,
        "source": source_id,
        "source_label": weak_node.get("label", source_id),
        "source_health": _round(source_health),
        "total_nodes": len(nodes),
        "reachable_nodes": reachable,
        "unreachable_nodes": disconnected,
        "pssi": _round(pssi),
        "diagnosis": {
            "causes": issues,
            "confidence": _round(confidence),
            "summary": (
                f"Stress originates at {source_id} ({weak_node.get('label', source_id)}, "
                f"health {source_health:.2f}) and spreads across {reachable} of {len(nodes)} connected nodes "
                f"in {len(steps) - 1} hop(s)."
                + (f" {disconnected} node(s) are disconnected from this origin." if disconnected > 0 else "")
            ),
        },
        "environment_snapshot": latest,
        "computed_at": datetime.now(timezone.utc).isoformat(),
        "method": "Weighted hop-by-hop propagation over the extracted skeleton graph (NetworkX-derived topology).",
    }


# ── Growth forecast ────────────────────────────────────────────────────

PX_PER_CM = 10.0  # 600x450 analysis frame calibration


def _score_in_range(value, ideal_lo, ideal_hi, hard_lo, hard_hi):
    """1.0 inside ideal range, dropping linearly to 0 at the hard limits."""
    if value is None:
        return None
    if ideal_lo <= value <= ideal_hi:
        return 1.0
    if value < ideal_lo:
        if value <= hard_lo:
            return 0.0
        return (value - hard_lo) / (ideal_lo - hard_lo)
    if value >= hard_hi:
        return 0.0
    return (hard_hi - value) / (hard_hi - ideal_hi)


def _environment_suitability(latest):
    spec = {
        "soilMoisture": (35, 70, 10, 95, 0.30),
        "temperature": (18, 30, 5, 42, 0.25),
        "light": (400, 1000, 100, 1800, 0.25),
        "humidity": (40, 70, 15, 95, 0.20),
    }
    total_weight = 0.0
    weighted = 0.0
    scores = {}
    for key, (ilo, ihi, hlo, hhi, weight) in spec.items():
        score = _score_in_range(latest.get(key), ilo, ihi, hlo, hhi)
        if score is None:
            continue
        scores[key] = _round(score)
        weighted += score * weight
        total_weight += weight
    if total_weight == 0:
        return 0.7, scores  # neutral fallback when no sensors are available
    return weighted / total_weight, scores


def _pssi_trend(history):
    """Least-squares slope of PSSI per day over the most recent readings."""
    readings = [r for r in (history or []) if isinstance(r, dict) and r.get("pssi") is not None and r.get("day") is not None]
    readings = readings[-12:]
    if len(readings) < 2:
        return 0.0, len(readings)
    xs = [_num(r["day"]) for r in readings]
    ys = [_num(r["pssi"]) for r in readings]
    n = len(xs)
    mean_x = sum(xs) / n
    mean_y = sum(ys) / n
    denom = sum((x - mean_x) ** 2 for x in xs)
    if denom == 0:
        return 0.0, n
    slope = sum((x - mean_x) * (y - mean_y) for x, y in zip(xs, ys)) / denom
    return slope, n


def compute_growth_forecast(graph, history, environment, days=7):
    """Project plant health and growth from measured graph, history and sensors."""
    days = int(_clamp(int(days), 1, 90))
    nodes, _, valid_edges, node_map = _graph_stats(graph)
    forecast = []

    # Current structure metrics measured from the extracted skeleton graph
    if nodes:
        xs = [_num(n.get("x")) for n in nodes]
        ys = [_num(n.get("y")) for n in nodes]
        height_cm = max(1.0, (max(ys) - min(ys)) / PX_PER_CM)
        canopy_cm = max(1.0, (max(xs) - min(xs)) / PX_PER_CM)
        healths = [_clamp(_num(n.get("health"), 0.5), 0, 1) for n in nodes]
        avg_health = sum(healths) / len(healths)
        degree = {}
        for e in valid_edges:
            degree[e["from"]] = degree.get(e["from"], 0) + 1
            degree[e["to"]] = degree.get(e["to"], 0) + 1
        leaf_count = sum(1 for n in nodes if degree.get(n["id"], 0) <= 1)
    else:
        height_cm = 25.0
        canopy_cm = 15.0
        avg_health = 0.7
        leaf_count = 0

    edge_strengths = [_clamp(_num(e.get("weight"), 0.5), 0, 1) for e in valid_edges]
    avg_edge_strength = sum(edge_strengths) / len(edge_strengths) if edge_strengths else 0.5

    slope, readings_used = _pssi_trend(history)
    latest_hist_pssi = None
    if history:
        for r in reversed(history):
            if isinstance(r, dict) and r.get("pssi") is not None:
                latest_hist_pssi = _num(r["pssi"])
                break
    current_pssi = _clamp(_num(graph.get("pssi"), latest_hist_pssi if latest_hist_pssi is not None else 0.7), 0.05, 1.0)

    issues, latest_env = environment_issues(environment, history)
    suitability, sensor_scores = _environment_suitability(latest_env)

    # Growth rate (cm/day) from environment suitability, current health and trend
    pssi_factor = _clamp(0.5 + 0.5 * current_pssi, 0.5, 1.0)
    trend_factor = _clamp(1.0 + slope * 50.0, 0.4, 1.4)
    health_factor = _clamp(0.6 + 0.4 * avg_health, 0.6, 1.0)
    growth_rate = 0.30 * suitability * pssi_factor * trend_factor * health_factor

    # PSSI projection: damped historical trend + environment drift
    env_drift = (suitability - 0.75) * 0.004
    damp = 0.92
    accumulated = 0.0
    for d in range(days + 1):
        if d > 0:
            accumulated += (damp ** d)
            projected = current_pssi + slope * accumulated + env_drift * d
        else:
            projected = current_pssi
        projected = _clamp(projected, 0.05, 0.99)
        forecast.append({
            "day": d,
            "pssi": _round(projected, 3),
            "height_cm": _round(height_cm + growth_rate * d, 2),
        })

    predicted_pssi = forecast[-1]["pssi"]
    height_gain = growth_rate * days
    predicted_height = height_cm + height_gain
    new_nodes = int(round(growth_rate * days * 0.8))
    canopy_expansion = round(growth_rate * 0.6 * days, 2)

    risk_score = _clamp((1.0 - predicted_pssi) * 0.7 + (1.0 - suitability) * 0.6, 0, 1)
    if risk_score < 0.35:
        stress_risk = "Low"
    elif risk_score < 0.65:
        stress_risk = "Medium"
    else:
        stress_risk = "High"

    # Human-readable insights derived from the real measurements
    insights = []
    if slope < -0.001:
        insights.append({
            "icon": "📉", "type": "alert" if slope < -0.003 else "warn",
            "text": f"Recent PSSI trend is declining ({slope * 30:+.2f} per 30 days across the last {readings_used} readings).",
        })
    elif slope > 0.001:
        insights.append({
            "icon": "📈", "type": "good",
            "text": f"Recent PSSI trend is improving (+{slope * 30:.2f} per 30 days across the last {readings_used} readings).",
        })
    else:
        insights.append({
            "icon": "➖", "type": "info",
            "text": f"Recent PSSI is stable across the last {readings_used} readings (trend {slope * 30:+.2f} per 30 days).",
        })

    for issue in issues[:3]:
        insights.append({
            "icon": issue["icon"],
            "type": "alert" if issue["severity"] == "high" else "warn" if issue["severity"] == "medium" else "info",
            "text": issue["detail"],
        })

    if predicted_pssi >= 0.8:
        insights.append({"icon": "🌿", "type": "good", "text": f"Projected PSSI in {days} day(s) is {predicted_pssi:.2f} (healthy range)."})
    elif predicted_pssi >= 0.65:
        insights.append({"icon": "⚠️", "type": "warn", "text": f"Projected PSSI in {days} day(s) is {predicted_pssi:.2f} (mild stress range)."})
    else:
        insights.append({"icon": "🔴", "type": "alert", "text": f"Projected PSSI in {days} day(s) is {predicted_pssi:.2f} — intervention recommended."})

    insights.append({
        "icon": "🌱", "type": "good" if new_nodes > 0 else "info",
        "text": f"Estimated growth rate is {growth_rate:.2f} cm/day at {suitability * 100:.0f}% environment suitability"
                + (f" (~{new_nodes} new node(s) expected)." if new_nodes > 0 else " (no new nodes expected in this window)."),
    })
    if days > 14:
        insights.append({"icon": "🔭", "type": "warn", "text": "Extended prediction window: confidence decreases beyond 14 days."})

    return {
        "days": days,
        "current_pssi": _round(current_pssi),
        "predicted_pssi": _round(predicted_pssi),
        "pssi_slope_per_day": _round(slope, 5),
        "readings_used": readings_used,
        "current_height_cm": _round(height_cm),
        "predicted_height_cm": _round(predicted_height),
        "height_gain_cm": _round(height_gain),
        "growth_rate_cm_per_day": _round(growth_rate, 3),
        "new_nodes": new_nodes,
        "canopy_width_cm": _round(canopy_cm),
        "canopy_expansion_cm": canopy_expansion,
        "node_count": len(nodes),
        "leaf_count": leaf_count,
        "avg_node_health": _round(avg_health),
        "avg_edge_strength": _round(avg_edge_strength),
        "environment_suitability": _round(suitability),
        "sensor_scores": sensor_scores,
        "environment_snapshot": latest_env,
        "stress_risk": stress_risk,
        "risk_score": _round(risk_score),
        "forecast": forecast,
        "insights": insights[:6],
        "environment_issues": issues,
        "method": "PSSI least-squares trend regression (last 12 readings) + environment suitability drift; growth rate from sensor suitability, node health and trend.",
        "computed_at": datetime.now(timezone.utc).isoformat(),
    }
