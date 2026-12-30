import math

import numpy as np
import networkx as nx
from scipy.ndimage import convolve


def _clamp(value, lo, hi):
    return max(lo, min(hi, value))


def _evenly_spaced(items, k):
    """Deterministically pick up to k evenly spaced items from an ordered list."""
    if k <= 0 or not items:
        return []
    if len(items) <= k:
        return list(items)
    step = len(items) / float(k)
    return [items[int(i * step)] for i in range(k)]


def build_graph_from_skeleton(skeleton, target_width=600, target_height=450):
    """
    Convert a 1-pixel binary skeleton into a simplified structural graph.

    The result is fully deterministic for a given skeleton:
    - key nodes are sampled evenly from junctions and endpoints
    - edges are the minimum spanning tree over shortest skeleton paths
    - edge weight = structural integrity derived from branch path length
    - node health = combination of incident edge integrity and connectivity
    - PSSI = weighted blend of mean edge integrity and node density
    """
    # skeleton is a 2D boolean numpy array
    h, w = skeleton.shape

    # 1. Find nodes (junctions and endpoints)
    # Counting 8-neighbors of each skeleton pixel
    kernel = np.array([[1, 1, 1],
                       [1, 10, 1],
                       [1, 1, 1]])

    filtered = convolve(skeleton.astype(np.uint8), kernel, mode='constant', cval=0)

    # 11: endpoint (center=10 + 1 neighbor)
    # >= 13: junction (center=10 + 3 or more neighbors)
    endpoints = np.argwhere(filtered == 11)
    junctions = np.argwhere(filtered >= 13)

    # Build full pixel graph (points are in row-major order => deterministic)
    y_coords, x_coords = np.nonzero(skeleton)
    points = list(zip(y_coords.tolist(), x_coords.tolist()))
    if not points:
        return {"nodes": [], "edges": [], "pssi": 0.0}

    point_to_idx = {p: i for i, p in enumerate(points)}

    full_G = nx.Graph()
    for y, x in points:
        idx = point_to_idx[(y, x)]
        full_G.add_node(idx, y=y, x=x)
        # Check 8-neighbors
        for dy in [-1, 0, 1]:
            for dx in [-1, 0, 1]:
                if dy == 0 and dx == 0:
                    continue
                ny, nx_ = y + dy, x + dx
                if (ny, nx_) in point_to_idx:
                    nidx = point_to_idx[(ny, nx_)]
                    dist = 1.0 if dy == 0 or dx == 0 else 1.414
                    full_G.add_edge(idx, nidx, weight=dist)

    # Deterministically sample key junctions/endpoints
    junction_points = _evenly_spaced(sorted((int(p[0]), int(p[1])) for p in junctions), 10)
    endpoint_points = _evenly_spaced(sorted((int(p[0]), int(p[1])) for p in endpoints), 10)
    key_points = []
    for p in junction_points + endpoint_points:
        if p in point_to_idx and p not in key_points:
            key_points.append(p)

    # If not enough key points, sample evenly from all skeleton points
    if len(key_points) < 15:
        remaining = [p for p in points if p not in set(key_points)]
        needed = min(15 - len(key_points), len(remaining))
        key_points.extend(_evenly_spaced(remaining, needed))

    key_indices = [point_to_idx[p] for p in key_points if p in point_to_idx]

    # Scale coordinates to fit the frontend canvas (600x450)
    scale_x = target_width / w if w > 0 else 1
    scale_y = target_height / h if h > 0 else 1

    # Connect key nodes using shortest paths on the full skeleton pixel graph
    mst_edges = []
    if len(key_indices) > 1:
        import itertools
        complete_G = nx.Graph()
        for i, j in itertools.combinations(key_indices, 2):
            try:
                length = nx.shortest_path_length(full_G, i, j, weight='weight')
                complete_G.add_edge(i, j, weight=length)
            except nx.NetworkXNoPath:
                pass
        if len(complete_G.nodes) > 0:
            mst = nx.minimum_spanning_tree(complete_G)
            mst_edges = [(u, v, data['weight']) for u, v, data in mst.edges(data=True)]

    # Edge structural integrity: shorter internodes are stronger
    diagonal = math.hypot(w, h) if w > 0 and h > 0 else 1.0
    edges_data = []
    incident = {}
    for u, v, path_len in mst_edges:
        norm_dist = path_len / diagonal
        integrity = _clamp(1.0 - 0.8 * norm_dist, 0.15, 0.95)
        integrity = float(f"{integrity:.2f}")
        edges_data.append({
            "from": f"N_{u}",
            "to": f"N_{v}",
            "weight": integrity,  # structural integrity of the branch
        })
        incident.setdefault(u, []).append(integrity)
        incident.setdefault(v, []).append(integrity)

    # Node health from incident branch integrity + connectivity
    nodes_data = []
    for i in key_indices:
        y, x = full_G.nodes[i]['y'], full_G.nodes[i]['x']
        node_id = f"N_{i}"
        incident_weights = incident.get(i, [])
        degree = len(incident_weights)
        if degree > 0:
            avg_incident = sum(incident_weights) / degree
            health = 0.55 + 0.38 * avg_incident + 0.02 * min(degree, 3)
        else:
            health = 0.5
        health = _clamp(health, 0.15, 0.97)
        nodes_data.append({
            "id": node_id,
            "x": int(x * scale_x),
            "y": int(y * scale_y),
            "label": f"Node {i}",
            "health": float(f"{health:.2f}"),
            "degree": degree,
        })

    # Calculate PSSI from graph integrity and node density
    pssi = 0.5
    if len(edges_data) > 0 and len(nodes_data) > 0:
        avg_weight = sum(e['weight'] for e in edges_data) / len(edges_data)
        node_density = min(1.0, len(nodes_data) / 15.0)
        pssi = _clamp(avg_weight * 0.7 + node_density * 0.3, 0.1, 0.98)

    return {
        "nodes": nodes_data,
        "edges": edges_data,
        "pssi": float(f"{pssi:.2f}")
    }
