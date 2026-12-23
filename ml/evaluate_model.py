import joblib
import pandas as pd
from pathlib import Path
from sklearn.metrics import accuracy_score, roc_auc_score, classification_report, confusion_matrix

ROOT = Path(__file__).resolve().parent.parent
DATA_PATH = ROOT / 'datasets' / 'server_telemetry.csv'
MODEL_PATH = ROOT / 'ml' / 'models' / 'model.pkl'
FEATURES = [
    'cpu',
    'ram',
    'disk',
    'temperature',
    'latency',
    'throughput',
    'error_rate',
    'response_time',
    'active_processes',
    'uptime_hours',
    'health_score'
]


def evaluate():
    payload = joblib.load(MODEL_PATH)
    df = pd.read_csv(DATA_PATH)
    X = df[FEATURES]
    y = df['failure']

    X_scaled = payload['scaler'].transform(X)
    model = payload['model']

    y_pred = model.predict(X_scaled)
    y_prob = model.predict_proba(X_scaled)[:, 1]

    print('Evaluation results:')
    print(f'  Accuracy: {accuracy_score(y, y_pred):.4f}')
    print(f'  ROC AUC: {roc_auc_score(y, y_prob):.4f}')
    print('\nClassification report:')
    print(classification_report(y, y_pred, digits=4))
    print('Confusion matrix:')
    print(confusion_matrix(y, y_pred))

    if hasattr(model, 'feature_importances_'):
        import numpy as np
        importances = model.feature_importances_
        ranked = sorted(zip(FEATURES, importances), key=lambda item: item[1], reverse=True)
        print('\nFeature importances:')
        for name, score in ranked:
            print(f'  {name}: {score:.4f}')


if __name__ == '__main__':
    evaluate()
