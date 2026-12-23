import pandas as pd
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW_PATH = ROOT / 'datasets' / 'server_telemetry.csv'
CLEAN_PATH = ROOT / 'datasets' / 'server_telemetry_clean.csv'

NUMERIC_COLUMNS = [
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
    'health_score',
    'failure'
]


def preprocess():
    df = pd.read_csv(RAW_PATH)
    df = df[NUMERIC_COLUMNS].copy()

    for column in NUMERIC_COLUMNS:
        df[column] = df[column].fillna(df[column].median())

    df['cpu'] = df['cpu'].clip(0, 100)
    df['ram'] = df['ram'].clip(0, 100)
    df['disk'] = df['disk'].clip(0, 100)
    df['temperature'] = df['temperature'].clip(0, 120)
    df['latency'] = df['latency'].clip(lower=0)
    df['throughput'] = df['throughput'].clip(lower=0)
    df['error_rate'] = df['error_rate'].clip(lower=0)
    df['response_time'] = df['response_time'].clip(lower=0)
    df['active_processes'] = df['active_processes'].clip(lower=0)
    df['uptime_hours'] = df['uptime_hours'].clip(lower=0)
    df['health_score'] = df['health_score'].clip(0, 100)

    df.to_csv(CLEAN_PATH, index=False)
    print(f'Cleaned dataset saved to {CLEAN_PATH}')


if __name__ == '__main__':
    preprocess()
