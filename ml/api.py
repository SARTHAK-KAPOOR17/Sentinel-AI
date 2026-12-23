import joblib
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from typing import List, Optional
from pathlib import Path

ROOT = Path(__file__).resolve().parent
MODEL_FILE = ROOT / 'models' / 'model.pkl'

app = FastAPI(title='Sentinel AI ML Service')

class PredictionInput(BaseModel):
    cpu: float = Field(..., ge=0, le=100)
    ram: float = Field(..., ge=0, le=100)
    disk: float = Field(..., ge=0, le=100)
    temperature: float = Field(..., ge=0, le=120)
    latency: float = Field(..., ge=0)
    throughput: float = Field(..., ge=0)
    error_rate: float = Field(..., ge=0)
    response_time: float = Field(..., ge=0)
    active_processes: int = Field(..., ge=0)
    uptime_hours: float = Field(..., ge=0)
    health_score: Optional[float] = Field(None, ge=0, le=100)

class ExplainItem(BaseModel):
    label: str
    value: str
    weight: float

class PredictionResponse(BaseModel):
    probability: int
    riskLevel: str
    dangerLabel: str
    recommendation: str
    rootCause: str
    estimatedDowntime: str
    predictedConfidence: str
    explanation: List[ExplainItem]


def load_model():
    if not MODEL_FILE.exists():
        raise FileNotFoundError(f'Model file not found at {MODEL_FILE}')
    return joblib.load(MODEL_FILE)

MODEL_PAYLOAD = load_model()
MODEL = MODEL_PAYLOAD['model']
SCALER = MODEL_PAYLOAD['scaler']
FEATURES = MODEL_PAYLOAD['features']
MODEL_NAME = MODEL_PAYLOAD.get('model_name', 'model')


def compute_explanation(inputs):
    values = [inputs[feature] for feature in FEATURES]
    labels = {
        'cpu': 'CPU',
        'ram': 'RAM',
        'disk': 'Disk',
        'temperature': 'Temperature',
        'latency': 'Latency',
        'throughput': 'Throughput',
        'error_rate': 'Errors',
        'response_time': 'Response',
        'active_processes': 'Processes',
        'uptime_hours': 'Uptime',
        'health_score': 'Health'
    }

    if hasattr(MODEL, 'coef_'):
        import numpy as np
        contributions = np.abs(np.array(MODEL.coef_[0]) * np.array(values))
        weights = contributions / (contributions.sum() + 1e-9)
    else:
        import numpy as np
        importance = np.array(getattr(MODEL, 'feature_importances_', np.zeros(len(FEATURES))))
        weights = importance / (importance.sum() + 1e-9)

    items = [
        {
            'label': labels[feature],
            'value': f'{inputs[feature]:.1f}' if isinstance(inputs[feature], (int, float)) else str(inputs[feature]),
            'weight': float(round(weights[idx] * 100, 1))
        }
        for idx, feature in enumerate(FEATURES)
    ]

    items.sort(key=lambda item: item['weight'], reverse=True)
    return items[:5]


def make_prediction(payload):
    data = {feature: getattr(payload, feature) for feature in FEATURES}
    if data['health_score'] is None:
        data['health_score'] = float(max(10, 100 - (data['cpu'] * 0.55 + data['ram'] * 0.4 + data['error_rate'] * 20)))

    feature_vector = [data[feature] for feature in FEATURES]
    scaled = SCALER.transform([feature_vector])
    probability = float(MODEL.predict_proba(scaled)[0][1])
    probability_pct = int(round(probability * 100))

    if probability > 0.92:
        risk_level = 'Critical'
        danger_label = 'Imminent failure'
        recommendation = 'Restart service, reroute traffic, and inspect hardware'
    elif probability > 0.78:
        risk_level = 'High risk'
        danger_label = 'Critical alert'
        recommendation = 'Scale capacity and clear suspicious load patterns'
    elif probability > 0.60:
        risk_level = 'Warning'
        danger_label = 'Performance degradation'
        recommendation = 'Investigate memory and disk pressure'
    elif probability > 0.45:
        risk_level = 'Watch'
        danger_label = 'Increased variance'
        recommendation = 'Continue monitoring and rebalance workloads'
    else:
        risk_level = 'Healthy'
        danger_label = 'Operational'
        recommendation = 'Maintain normal operations'

    root_cause = 'CPU pressure' if payload.cpu > 80 else 'Memory pressure' if payload.ram > 75 else 'Disk saturation' if payload.disk > 85 else 'Thermal drift' if payload.temperature > 72 else 'Error bursts'
    confidence = int(round(80 + min(20, probability * 20)))
    estimated_downtime = f'{max(5, int((1 - probability) * 100))} mins' if probability > 0.5 else f'{max(12, int((1 - probability) * 120))} mins'

    return {
        'probability': probability_pct,
        'riskLevel': risk_level,
        'dangerLabel': danger_label,
        'recommendation': recommendation,
        'rootCause': root_cause,
        'estimatedDowntime': estimated_downtime,
        'predictedConfidence': f'{confidence}%',
        'explanation': compute_explanation(data)
    }


@app.post('/predict', response_model=PredictionResponse)
def predict(payload: PredictionInput):
    try:
        return make_prediction(payload)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@app.get('/health')
def health():
    return {
        'status': 'ok',
        'model': MODEL_NAME,
        'features': FEATURES
    }


if __name__ == '__main__':
    import uvicorn
    uvicorn.run('ml.api:app', host='0.0.0.0', port=8000, reload=True)
