import joblib
import pandas as pd
from pathlib import Path
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, roc_auc_score, classification_report
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from xgboost import XGBClassifier

ROOT = Path(__file__).resolve().parent.parent
DATA_PATH = ROOT / 'datasets' / 'server_telemetry.csv'
MODEL_DIR = ROOT / 'ml' / 'models'
MODEL_PATH = MODEL_DIR / 'model.pkl'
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

MODELS = {
    'logistic_regression': LogisticRegression(max_iter=1200, class_weight='balanced', random_state=42),
    'random_forest': RandomForestClassifier(n_estimators=150, max_depth=10, class_weight='balanced', random_state=42),
    'xgboost': XGBClassifier(use_label_encoder=False, eval_metric='logloss', n_estimators=150, max_depth=6, random_state=42)
}


def load_data():
    df = pd.read_csv(DATA_PATH)
    df = df.dropna()
    X = df[FEATURES]
    y = df['failure']
    return train_test_split(X, y, test_size=0.2, random_state=42, stratify=y)


def train_and_select_best():
    X_train, X_test, y_train, y_test = load_data()
    scaler = StandardScaler()
    X_train_scaled = scaler.fit_transform(X_train)
    X_test_scaled = scaler.transform(X_test)

    best_score = -1.0
    best_result = None

    for name, model in MODELS.items():
        print(f'Training {name}...')
        model.fit(X_train_scaled, y_train)
        y_pred = model.predict(X_test_scaled)
        y_prob = model.predict_proba(X_test_scaled)[:, 1]
        accuracy = accuracy_score(y_test, y_pred)
        auc = roc_auc_score(y_test, y_prob)

        print(f'  accuracy: {accuracy:.4f}, roc_auc: {auc:.4f}')
        print(classification_report(y_test, y_pred, digits=4))

        if auc > best_score:
            best_score = auc
            best_result = {
                'name': name,
                'model': model,
                'accuracy': accuracy,
                'roc_auc': auc
            }

    return best_result, scaler


def save_best_model(best_result, scaler):
    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    payload = {
        'model': best_result['model'],
        'scaler': scaler,
        'features': FEATURES,
        'model_name': best_result['name']
    }
    joblib.dump(payload, MODEL_PATH)
    print(f'Saved best model ({best_result["name"]}) to {MODEL_PATH}')


if __name__ == '__main__':
    result, scaler = train_and_select_best()
    save_best_model(result, scaler)
