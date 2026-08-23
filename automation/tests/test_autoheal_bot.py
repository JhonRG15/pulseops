import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from autoheal_bot import DEFAULT_RUNBOOK, RUNBOOKS, select_runbook  # noqa: E402


def test_select_runbook_returns_specific_steps_for_known_type():
    assert select_runbook("database") == RUNBOOKS["database"]
    assert len(select_runbook("payments")) >= 2


def test_select_runbook_falls_back_to_default_for_unknown_type():
    assert select_runbook("quantum-computer") == DEFAULT_RUNBOOK


def test_all_runbooks_have_at_least_one_step():
    for host_type, steps in RUNBOOKS.items():
        assert len(steps) > 0, f"runbook vacio para {host_type}"
