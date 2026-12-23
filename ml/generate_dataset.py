import csv
import math
import random
from pathlib import Path

OUTPUT_PATH = Path(__file__).resolve().parent.parent / 'datasets' / 'server_telemetry.csv'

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
    'health_score',
    'failure'
]

SERVER_TYPES = [
    {
        'name': 'application',
        'cpu_base': 38,
        'ram_base': 45,
        'disk_base': 45,
        'temperature_base': 54,
        'latency_base': 85,
        'throughput_base': 220,
        'error_base': 0.12,
        'response_base': 170,
        'active_processes_base': 145,
        'uptime_base': 940
    },
    {
        'name': 'database',
        'cpu_base': 52,
        'ram_base': 60,
        'disk_base': 72,
        'temperature_base': 62,
        'latency_base': 110,
        'throughput_base': 180,
        'error_base': 0.22,
        'response_base': 190,
        'active_processes_base': 180,
        'uptime_base': 760
    },
    {
        'name': 'cache',
        'cpu_base': 30,
        'ram_base': 40,
        'disk_base': 32,
        'temperature_base': 50,
        'latency_base': 55,
        'throughput_base': 260,
        'error_base': 0.08,
        'response_base': 120,
        'active_processes_base': 112,
        'uptime_base': 980
    }
]


def clamp(value, minimum=0, maximum=100):
    return max(minimum, min(maximum, value))


def build_row(profile):
    cpu = clamp(random.gauss(profile['cpu_base'], 18))
    ram = clamp(random.gauss(profile['ram_base'], 15))
    disk = clamp(random.gauss(profile['disk_base'], 18))
    temperature = clamp(random.gauss(profile['temperature_base'], 8), 20, 105)
    latency = clamp(random.gauss(profile['latency_base'], 28), 10, 400)
    throughput = clamp(random.gauss(profile['throughput_base'], 55), 20, 520)
    error_rate = clamp(random.gauss(profile['error_base'], 0.25), 0.0, 3.5)
    response_time = clamp(random.gauss(profile['response_base'], 85), 40, 650)
    active_processes = int(clamp(random.gauss(profile['active_processes_base'], 45), 30, 380))
    uptime_hours = int(clamp(random.gauss(profile['uptime_base'], 180), 12, 1300))

    cpu_factor = (cpu / 100) ** 2
    ram_factor = (ram / 100) ** 1.5
    disk_factor = max(0, (disk - 70) / 30)
    temp_factor = max(0, (temperature - 60) / 30)
    latency_factor = max(0, (latency - 120) / 200)
    error_factor = error_rate / 2.5
    response_factor = max(0, (response_time - 180) / 350)
    uptime_factor = max(0, (400 - uptime_hours) / 400)

    failure_score = (
        0.30 * cpu_factor +
        0.22 * ram_factor +
        0.18 * disk_factor +
        0.14 * temp_factor +
        0.08 * error_factor +
        0.05 * latency_factor +
        0.03 * response_factor +
        0.02 * uptime_factor
    )

    failure_probability = 1 / (1 + math.exp(-12 * (failure_score - 0.35)))
    failure = int(random.random() < failure_probability)

    health_score = int(clamp(100 - (failure_score * 92) - (error_rate * 10) + random.gauss(0, 4), 5, 100))

    if failure and random.random() < 0.35:
        temperature = clamp(temperature + random.uniform(6, 16), 20, 105)
        error_rate = clamp(error_rate + random.uniform(0.1, 1.1), 0.0, 4.5)
        latency = clamp(latency + random.uniform(10, 40), 10, 420)
        response_time = clamp(response_time + random.uniform(20, 80), 40, 750)

    if health_score < 40:
        throughput = clamp(throughput - random.uniform(15, 40), 20, 520)

    return {
        'cpu': round(cpu, 1),
        'ram': round(ram, 1),
        'disk': round(disk, 1),
        'temperature': round(temperature, 1),
        'latency': round(latency, 1),
        'throughput': round(throughput, 1),
        'error_rate': round(error_rate, 3),
        'response_time': round(response_time, 1),
        'active_processes': active_processes,
        'uptime_hours': uptime_hours,
        'health_score': health_score,
        'failure': failure
    }


def generate_dataset(rows=100000):
    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    random.seed(42)

    with open(OUTPUT_PATH, mode='w', newline='', encoding='utf-8') as csvfile:
        writer = csv.DictWriter(csvfile, fieldnames=FEATURES)
        writer.writeheader()
        for _ in range(rows):
            profile = random.choice(SERVER_TYPES)
            row = build_row(profile)
            writer.writerow(row)

    print(f'Generated {rows} rows to {OUTPUT_PATH}')


if __name__ == '__main__':
    generate_dataset()
