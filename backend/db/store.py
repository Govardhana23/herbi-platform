import json
import os
import time

# In-memory database mimicking a real DB.
# In a full production system, this would be SQLAlchemy / PostgreSQL.

class DB:
    def __init__(self):
        self.state_file = os.path.join(os.path.dirname(__file__), '..', 'data', 'state.json')
        os.makedirs(os.path.dirname(self.state_file), exist_ok=True)
        self.plants = [
            {'id': 'P101', 'name': 'Money Plant', 'species': 'Epipremnum aureum', 'age': 45, 'pssi': 0.87, 'stress': 'Healthy', 'location': [12.9716, 77.5946], 'owner': 'Govardhan', 'img': '🪴'},
            {'id': 'P102', 'name': 'Peace Lily', 'species': 'Spathiphyllum', 'age': 34, 'pssi': 0.72, 'stress': 'Mild', 'location': [13.0827, 80.2707], 'owner': 'Priya', 'img': '🌿'},
            {'id': 'P103', 'name': 'Snake Plant', 'species': 'Dracaena trifasciata', 'age': 60, 'pssi': 0.93, 'stress': 'Healthy', 'location': [28.6139, 77.2090], 'owner': 'Arjun', 'img': '🌱'},
            {'id': 'P104', 'name': 'Basil', 'species': 'Ocimum basilicum', 'age': 21, 'pssi': 0.45, 'stress': 'Moderate', 'location': [19.0760, 72.8777], 'owner': 'Meera', 'img': '🌿'},
            {'id': 'P105', 'name': 'Aloe Vera', 'species': 'Aloe barbadensis', 'age': 90, 'pssi': 0.81, 'stress': 'Healthy', 'location': [17.3850, 78.4867], 'owner': 'Ravi', 'img': '🪴'},
            {'id': 'P106', 'name': 'Rose', 'species': 'Rosa', 'age:': 55, 'pssi': 0.38, 'stress': 'Severe', 'location': [22.5726, 88.3639], 'owner': 'Ananya', 'img': '🌹'},
            {'id': 'P107', 'name': 'Tulsi', 'species': 'Ocimum tenuiflorum', 'age': 40, 'pssi': 0.78, 'stress': 'Healthy', 'location': [26.9124, 75.7873], 'owner': 'Vikram', 'img': '🌱'},
            {'id': 'P108', 'name': 'Fern', 'species': 'Polypodiopsida', 'age': 28, 'pssi': 0.56, 'stress': 'Mild', 'location': [15.3173, 75.7139], 'owner': 'Divya', 'img': '🌿'},
        ]
        
        self.pssi_history = [
            {'day': 1, 'pssi': 0.92, 'temp': 28, 'humidity': 65, 'light': 800},
            {'day': 3, 'pssi': 0.90, 'temp': 29, 'humidity': 62, 'light': 820},
            {'day': 5, 'pssi': 0.88, 'temp': 31, 'humidity': 58, 'light': 750},
            {'day': 7, 'pssi': 0.85, 'temp': 33, 'humidity': 52, 'light': 680},
            {'day': 9, 'pssi': 0.82, 'temp': 34, 'humidity': 48, 'light': 600},
            {'day': 11, 'pssi': 0.79, 'temp': 35, 'humidity': 45, 'light': 550},
            {'day': 13, 'pssi': 0.76, 'temp': 33, 'humidity': 50, 'light': 620},
            {'day': 15, 'pssi': 0.78, 'temp': 31, 'humidity': 55, 'light': 700},
            {'day': 17, 'pssi': 0.80, 'temp': 30, 'humidity': 60, 'light': 780},
            {'day': 19, 'pssi': 0.83, 'temp': 29, 'humidity': 63, 'light': 810},
            {'day': 21, 'pssi': 0.85, 'temp': 28, 'humidity': 65, 'light': 830},
            {'day': 23, 'pssi': 0.82, 'temp': 30, 'humidity': 58, 'light': 760},
            {'day': 25, 'pssi': 0.78, 'temp': 32, 'humidity': 52, 'light': 690},
            {'day': 27, 'pssi': 0.75, 'temp': 34, 'humidity': 48, 'light': 610},
            {'day': 30, 'pssi': 0.72, 'temp': 33, 'humidity': 50, 'light': 650},
        ]

        self.health_timeline = [
            {'day': 1, 'status': 'Healthy', 'event': 'Initial observation. Strong structural integrity.', 'pssi': 0.92},
            {'day': 5, 'status': 'Healthy', 'event': 'Normal growth pattern. New branch detected at node B3.', 'pssi': 0.88},
            {'day': 8, 'status': 'Mild', 'event': 'Slight asymmetry detected in left branch cluster.', 'pssi': 0.82},
            {'day': 12, 'status': 'Mild', 'event': 'Growth slowdown. Branch angle deviation increased.', 'pssi': 0.76},
            {'day': 15, 'status': 'Moderate', 'event': 'Structural stress detected at node C2. Possible water imbalance.', 'pssi': 0.68},
            {'day': 18, 'status': 'Moderate', 'event': 'Stress propagation from C2 to C4 observed.', 'pssi': 0.64},
            {'day': 22, 'status': 'Mild', 'event': 'Recovery phase. Watering schedule adjusted.', 'pssi': 0.72},
            {'day': 26, 'status': 'Healthy', 'event': 'Full structural recovery. PSSI stabilized.', 'pssi': 0.85},
            {'day': 30, 'status': 'Healthy', 'event': 'New growth burst. 3 new branch nodes detected.', 'pssi': 0.87},
        ]
        
        self.latest_graph = {
            "nodes": [
                { 'id': 'R', 'x': 300, 'y': 420, 'label': 'Root', 'health': 1.0 },
                { 'id': 'A1', 'x': 300, 'y': 340, 'label': 'Main Stem', 'health': 0.95 },
                { 'id': 'B1', 'x': 200, 'y': 260, 'label': 'Left Branch', 'health': 0.85 },
                { 'id': 'B2', 'x': 400, 'y': 260, 'label': 'Right Branch', 'health': 0.90 },
                { 'id': 'C1', 'x': 140, 'y': 180, 'label': 'Left Sub-1', 'health': 0.78 },
                { 'id': 'C2', 'x': 260, 'y': 190, 'label': 'Left Sub-2', 'health': 0.55 },
                { 'id': 'C3', 'x': 360, 'y': 180, 'label': 'Right Sub-1', 'health': 0.88 },
                { 'id': 'C4', 'x': 460, 'y': 190, 'label': 'Right Sub-2', 'health': 0.45 },
            ],
            "edges": [
                { 'from': 'R', 'to': 'A1', 'weight': 1.0 },
                { 'from': 'A1', 'to': 'B1', 'weight': 0.9 },
                { 'from': 'A1', 'to': 'B2', 'weight': 0.92 },
                { 'from': 'B1', 'to': 'C1', 'weight': 0.85 },
                { 'from': 'B1', 'to': 'C2', 'weight': 0.6 },
                { 'from': 'B2', 'to': 'C3', 'weight': 0.88 },
                { 'from': 'B2', 'to': 'C4', 'weight': 0.5 },
            ],
            "pssi": 0.85
        }

        self.stress_propagation = [
            {'step': 0, 'affected': ['C4'], 'source': 'C4', 'intensity': 0.9},
            {'step': 1, 'affected': ['C4', 'D5'], 'source': 'C4', 'intensity': 0.8},
            {'step': 2, 'affected': ['C4', 'D5', 'D6'], 'source': 'C4', 'intensity': 0.7},
            {'step': 3, 'affected': ['C4', 'D5', 'D6', 'B2'], 'source': 'C4', 'intensity': 0.6},
            {'step': 4, 'affected': ['C4', 'D5', 'D6', 'B2', 'C3'], 'source': 'C4', 'intensity': 0.5},
            {'step': 5, 'affected': ['C4', 'D5', 'D6', 'B2', 'C3', 'D4'], 'source': 'C4', 'intensity': 0.4},
        ]

        self.users = [
            {'rank': 1, 'name': 'Govardhan', 'username': 'plant_guardian', 'score': 920, 'badge': '🏆', 'plants': 5, 'streak': 14},
            {'rank': 2, 'name': 'Priya', 'username': 'eco_protector', 'score': 870, 'badge': '🥈', 'plants': 4, 'streak': 10},
            {'rank': 3, 'name': 'Arjun', 'username': 'growth_tracker', 'score': 820, 'badge': '🥉', 'plants': 3, 'streak': 8},
            {'rank': 4, 'name': 'Meera', 'username': 'green_thumb', 'score': 750, 'badge': '🌿', 'plants': 3, 'streak': 6},
            {'rank': 5, 'name': 'Ravi', 'username': 'plant_whisperer', 'score': 680, 'badge': '🌱', 'plants': 2, 'streak': 5},
            {'rank': 6, 'name': 'Ananya', 'username': 'leaf_lover', 'score': 620, 'badge': '🍃', 'plants': 4, 'streak': 3},
            {'rank': 7, 'name': 'Vikram', 'username': 'root_master', 'score': 580, 'badge': '🌳', 'plants': 2, 'streak': 4},
            {'rank': 8, 'name': 'Divya', 'username': 'bloom_keeper', 'score': 510, 'badge': '🌸', 'plants': 3, 'streak': 2},
        ]

        self.badges = [
            {'name': 'Plant Doctor', 'icon': '🩺', 'desc': 'Diagnosed 10+ plant issues', 'earned': True, 'progress': 100},
            {'name': 'Growth Expert', 'icon': '📈', 'desc': 'Tracked 30+ growth cycles', 'earned': True, 'progress': 100},
            {'name': 'Eco Guardian', 'icon': '🛡️', 'desc': 'Maintained 5 healthy plants', 'earned': True, 'progress': 100},
            {'name': 'Early Detector', 'icon': '🔍', 'desc': 'Detected stress before visible symptoms', 'earned': False, 'progress': 70},
            {'name': 'Community Hero', 'icon': '🤝', 'desc': 'Helped 20 community members', 'earned': False, 'progress': 45},
            {'name': 'Streak Master', 'icon': '🔥', 'desc': '30-day monitoring streak', 'earned': False, 'progress': 60},
        ]

        self.environment_data = {
            'temperature': [28, 29, 31, 33, 34, 35, 33, 31, 30, 29, 28, 30, 32, 34, 33],
            'humidity': [65, 62, 58, 52, 48, 45, 50, 55, 60, 63, 65, 58, 52, 48, 50],
            'light': [800, 820, 750, 680, 600, 550, 620, 700, 780, 810, 830, 760, 690, 610, 650],
            'soilMoisture': [72, 68, 62, 55, 48, 42, 50, 58, 65, 70, 72, 64, 56, 46, 52],
        }

        self.care_recommendations = [
            {'type': 'water', 'icon': '💧', 'title': 'Adjust Watering', 'desc': 'Increase watering frequency. Soil moisture dropped 15% below optimal.', 'urgency': 'high'},
            {'type': 'light', 'icon': '☀️', 'title': 'Light Exposure', 'desc': 'Rotate plant for even light distribution. Growth asymmetry detected.', 'urgency': 'medium'},
            {'type': 'nutrient', 'icon': '🧪', 'title': 'Nutrient Check', 'desc': 'Consider adding nitrogen-rich fertilizer. Growth rate slowing.', 'urgency': 'low'},
            {'type': 'prune', 'icon': '✂️', 'title': 'Pruning Required', 'desc': 'Dead branch at node D6 should be removed to prevent stress spread.', 'urgency': 'high'},
            {'type': 'temperature', 'icon': '🌡️', 'title': 'Temperature Alert', 'desc': 'Ambient temperature exceeding 34°C. Move to cooler location.', 'urgency': 'medium'},
        ]

        
        self.detection_history = []
        
        self.load_state()
        
    def load_state(self):
        if os.path.exists(self.state_file):
            try:
                with open(self.state_file, 'r') as f:
                    data = json.load(f)
                    if 'latest_graph' in data:
                        self.latest_graph = data['latest_graph']
                    if 'pssi_history' in data:
                        self.pssi_history = data['pssi_history']
                    if 'detection_history' in data:
                        self.detection_history = data['detection_history']
            except Exception as e:
                print(f"Error loading state: {e}")
        # Backfill analysis timestamp for graphs saved before timestamps existed
        if isinstance(getattr(self, 'latest_graph', None), dict) and self.latest_graph.get("nodes"):
            if not self.latest_graph.get("timestamp"):
                try:
                    self.latest_graph["timestamp"] = os.path.getmtime(self.state_file)
                except OSError:
                    self.latest_graph["timestamp"] = time.time()

    def save_state(self):
        try:
            with open(self.state_file, 'w') as f:
                json.dump({
                    'latest_graph': self.latest_graph,
                    'pssi_history': self.pssi_history,
                    'detection_history': self.detection_history
                }, f)
        except Exception as e:
            print(f"Error saving state: {e}")

    def get_all_plants(self):
        return self.plants
        
    def get_plant_history(self):
        return self.pssi_history
        
    def get_latest_graph(self):
        return self.latest_graph
        
    def get_health_timeline(self):
        """Build the health event timeline from the real PSSI reading history."""
        readings = [r for r in (self.pssi_history or []) if isinstance(r, dict) and r.get('pssi') is not None]
        if not readings:
            return self.health_timeline  # fallback to seeded data only when no readings exist
        events = []
        prev = None
        for r in readings[-12:]:
            try:
                pssi = float(r['pssi'])
            except (TypeError, ValueError):
                continue
            if pssi >= 0.8:
                status = 'Healthy'
            elif pssi >= 0.65:
                status = 'Mild'
            elif pssi >= 0.5:
                status = 'Moderate'
            else:
                status = 'Severe'
            if prev is None:
                desc = f"Reading recorded. PSSI at {pssi:.2f}."
            else:
                delta = pssi - prev
                if delta > 0.005:
                    desc = f"PSSI improved by +{delta:.2f} to {pssi:.2f}."
                elif delta < -0.005:
                    desc = f"PSSI declined by {abs(delta):.2f} to {pssi:.2f}."
                else:
                    desc = f"PSSI stable at {pssi:.2f}."
            events.append({
                'day': r.get('day', len(events) + 1),
                'status': status,
                'event': desc,
                'pssi': pssi,
            })
            prev = pssi
        return events

    def get_stress_propagation(self):
        return self.stress_propagation
        
    def get_users(self):
        return self.users
        
    def get_badges(self):
        return self.badges
        
    def get_environment_data(self):
        return self.environment_data
        
    def get_care_recommendations(self):
        return self.care_recommendations
        
    def save_graph(self, graph_data):
        if isinstance(graph_data, dict) and not graph_data.get('timestamp'):
            graph_data['timestamp'] = time.time()
        self.latest_graph = graph_data
        self.save_state()

    def _latest_environment_value(self, key, default=None):
        env = self.environment_data or {}
        values = env.get(key)
        if isinstance(values, list) and values:
            return values[-1]
        return default

    def update_pssi_history(self, pssi):
        last_day = self.pssi_history[-1]['day'] if self.pssi_history else 0
        self.pssi_history.append({
            'day': last_day + 2,
            'pssi': float(pssi),
            'temp': self._latest_environment_value('temperature', 30),
            'humidity': self._latest_environment_value('humidity', 60),
            'light': self._latest_environment_value('light', 700)
        })
        self.save_state()

    def get_detection_history(self):
        return self.detection_history

    def save_detection(self, detection):
        self.detection_history.append(detection)
        if len(self.detection_history) > 100:
            self.detection_history.pop(0)
        self.save_state()

store = DB()
