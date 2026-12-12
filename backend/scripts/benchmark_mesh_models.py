"""List or latency-test free Mesh text models without exposing credentials."""

import argparse
import json
from pathlib import Path
import sys
import time

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import httpx
from openai import OpenAI

from app.config import get_settings


def free_text_models() -> list[dict]:
    settings = get_settings()
    if not settings.mesh_api_key:
        raise SystemExit("MESH_API_KEY is not configured")
    try:
        response = httpx.get(
            f"{settings.mesh_base_url.rstrip('/')}/models",
            headers={"Authorization": f"Bearer {settings.mesh_api_key}"},
            timeout=30,
        )
        response.raise_for_status()
        payload = response.json()
        models = payload if isinstance(payload, list) else payload.get("data", [])
        filtered = [
            model for model in models
            if model.get("model_type") == "text"
            and model.get("supports_completions_api", True)
            and model.get("supports_system_prompt", True)
        ]
        if filtered:
            return filtered
    except Exception:
        pass
    return [{"id": m, "name": m} for m in settings.model_failover_chain]


def benchmark(model_ids: list[str]) -> None:
    settings = get_settings()
    from app.services.mesh import mesh_gateway

    prompt = (
        "Return JSON only with keys headline and reason. Connect a streaming data "
        "course to a feature-store course in one concise, personalized sentence."
    )
    for model_id in model_ids:
        started = time.perf_counter()
        try:
            client = mesh_gateway._client_for_model(model_id) or OpenAI(
                api_key=settings.mesh_api_key,
                base_url=settings.mesh_base_url,
                timeout=30,
                max_retries=0,
            )
            response = client.chat.completions.create(
                model=model_id,
                temperature=0,
                max_tokens=250,
                messages=[
                    {"role": "system", "content": "Write concise grounded course recommendation copy as JSON."},
                    {"role": "user", "content": prompt},
                ],
            )
            latency = time.perf_counter() - started
            content = response.choices[0].message.content or ""
            try:
                clean = content.strip().removeprefix("```json").removesuffix("```").strip()
                json.loads(clean)
                valid_json = True
            except json.JSONDecodeError:
                valid_json = False
            usage = response.usage
            print(
                f"{model_id}\t{latency:.2f}s\tjson={valid_json}\t"
                f"tokens={(usage.prompt_tokens + usage.completion_tokens) if usage else 0}"
            )
        except Exception as exc:
            latency = time.perf_counter() - started
            print(
                f"{model_id}\t{latency:.2f}s\tfailed={type(exc).__name__}"
                f"\tstatus={getattr(exc, 'status_code', 'n/a')}"
            )


def main() -> None:
    parser = argparse.ArgumentParser(description="Benchmark model response times and JSON generation.")
    parser.add_argument("--models", nargs="*", help="Model IDs to latency-test")
    parser.add_argument("--list", action="store_true", help="List available models from the provider")
    parser.add_argument("--allow-paid", action="store_true", help="Benchmark explicitly supplied paid model IDs")
    args = parser.parse_args()

    settings = get_settings()
    if args.list:
        available = free_text_models()
        for model in available[:30]:
            print(f"{model['id']}\t{model.get('name', '')}")
        if len(available) > 30:
            print(f"... and {len(available) - 30} more models.")
        return

    targets = args.models or settings.model_failover_chain
    print(f"Benchmarking models: {', '.join(targets)}")
    benchmark(targets)


if __name__ == "__main__":
    main()
