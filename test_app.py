import unittest
from fastapi.testclient import TestClient
from app import app, model

client = TestClient(app)


class ForecastTests(unittest.TestCase):
    def test_health(self):
        self.assertTrue(client.get('/api/health').json()['synthetic'])

    def test_grid(self):
        for z, zone in enumerate(model['zones']):
            for d, day in enumerate(model['days']):
                for w, weather in enumerate(model['weather']):
                    response = client.post('/api/forecast', json=dict(zone=zone, day=day, weather=weather))
                    hourly = response.json()['hourly']
                    self.assertEqual(hourly, model['estimates'][z][d][w])
                    self.assertEqual(len(hourly), 24)
                    self.assertGreater(min(hourly), 0)
        self.assertGreaterEqual(sum(client.get('/api/metrics').json()['forecasts_since_start'].values()),84)

    def test_invalid(self):
        self.assertEqual(client.post('/api/forecast', json=dict(zone='Mars',day='Friday',weather='Dry')).status_code,422)
        self.assertEqual(client.post('/api/monitor', json={'records':[]}).status_code,422)

    def test_errors(self):
        result = client.post('/api/monitor', json={'records':[dict(forecast=12,observed=10),
                                                               dict(forecast=10,observed=14)]}).json()
        self.assertEqual(result['bias'], 1)
        self.assertEqual(result['mae'], 3)
