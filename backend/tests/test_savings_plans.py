"""存錢計畫 — docs/specs/savings-plans.md."""

from backend import models


def _account(db, name="日本畢旅", category="Fluid"):
    a = models.Asset(name=name, category=category, current_price=1)
    db.add(a)
    db.commit()
    return a


def test_create_a_dated_savings_plan_linked_to_an_account(client, db):
    acct = _account(db)
    r = client.post("/api/goals/", json={
        "name": "日本畢旅", "target_amount": 40000, "goal_type": "SAVINGS", "target_date": "2027-06-30", "asset_id": acct.id,
    })
    assert r.status_code == 200, r.text
    body = r.json()
    assert (body["target_date"], body["asset_id"], body["completed_at"]) == ("2027-06-30", acct.id, None)


def test_someday_plan_without_date_or_account(client, db):
    r = client.post("/api/goals/", json={"name": "出國讀博", "target_amount": 1500000, "goal_type": "SAVINGS"})
    assert r.status_code == 200
    assert r.json()["target_date"] is None


def test_unknown_account_is_refused(client, db):
    r = client.post("/api/goals/", json={"name": "x", "target_amount": 1, "goal_type": "SAVINGS", "asset_id": 999})
    assert r.status_code == 422
    acct = _account(db)
    goal = client.post("/api/goals/", json={"name": "x", "target_amount": 1, "goal_type": "SAVINGS", "asset_id": acct.id}).json()
    assert client.put(f"/api/goals/{goal['id']}", json={"asset_id": 999}).status_code == 422


def test_mark_done_and_reopen(client, db):
    goal = client.post("/api/goals/", json={"name": "牙套", "target_amount": 120000, "goal_type": "SAVINGS"}).json()
    done = client.put(f"/api/goals/{goal['id']}/completed", json={"completed": True}).json()
    assert done["completed_at"] is not None
    assert client.put(f"/api/goals/{goal['id']}/completed", json={"completed": False}).json()["completed_at"] is None


def test_other_goal_types_are_refused(client, db):
    """goals.md Revision 1: a net-worth target is the `net_worth_target` setting now."""
    r = client.post("/api/goals/", json={"name": "FIRE", "target_amount": 30000000, "goal_type": "NET_WORTH"})
    assert r.status_code == 422


def test_start_date_round_trips_and_cannot_follow_the_target(client, db):
    """savings-plans.md Revision 2."""
    r = client.post("/api/goals/", json={"name": "牙套", "target_amount": 80000, "target_date": "2027-12-31", "start_date": "2027-03-01"})
    assert r.status_code == 200 and r.json()["start_date"] == "2027-03-01"
    gid = r.json()["id"]
    assert client.put(f"/api/goals/{gid}", json={"start_date": None}).json()["start_date"] is None
    bad = client.post("/api/goals/", json={"name": "x", "target_amount": 1, "target_date": "2027-01-31", "start_date": "2027-03-01"})
    assert bad.status_code == 422


def test_monthly_amount_round_trips_and_must_be_positive(client, db):
    """savings-plans.md Revision 3."""
    r = client.post("/api/goals/", json={"name": "牙套", "target_amount": 80000, "monthly_amount": 3000})
    assert r.status_code == 200 and r.json()["monthly_amount"] == 3000
    gid = r.json()["id"]
    assert client.put(f"/api/goals/{gid}", json={"monthly_amount": None, "target_date": "2027-12-31"}).json()["monthly_amount"] is None
    assert client.post("/api/goals/", json={"name": "x", "target_amount": 1, "monthly_amount": 0}).status_code == 422
