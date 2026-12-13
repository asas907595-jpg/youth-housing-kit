#!/usr/bin/env python3
"""청년주거랩 테스트 러너: 계산 코어 단위 테스트 + 정적 사이트 검증."""
import json
import os
import sys

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))


def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


def run_core_tests():
    try:
        import quickjs
    except ImportError:
        print("quickjs 모듈이 필요합니다: pip install quickjs")
        return 1

    ctx = quickjs.Context()
    ctx.eval(read(os.path.join(BASE, "js", "core.js")))
    result = ctx.eval(read(os.path.join(BASE, "tests", "test_core.js")))
    result = json.loads(result.json())
    passed = int(result.get("passed", 0))
    failed = int(result.get("failed", 0))
    failures = result.get("failures", [])
    if isinstance(failures, dict):
        failures = list(failures.values())

    if failed:
        print(f"❌ 계산 코어 단위 테스트: {passed} 통과 / {failed} 실패")
        for f in failures:
            print("  -", f)
        return 1
    print(f"✅ 계산 코어 단위 테스트: {passed}건 전부 통과")
    return 0


def main():
    code = run_core_tests()
    print()
    import test_ui
    code_ui = test_ui.run()
    print()
    import validate
    code2 = validate.main()
    return 1 if (code or code_ui or code2) else 0


if __name__ == "__main__":
    sys.exit(main())
