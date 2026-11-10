from datetime import datetime
from decimal import Decimal
from uuid import UUID

from sqlalchemy import inspect, select

from app.core.security import utc
from app.models.records import Customer, Device, Estimate, EstimateItem, JobTask


def record(value):
    result = {}
    for column in inspect(value).mapper.column_attrs:
        item = getattr(value, column.key)
        if isinstance(item, Decimal):
            item = str(item)
        elif isinstance(item, UUID):
            item = str(item)
        elif isinstance(item, datetime):
            item = utc(item).isoformat()
        elif hasattr(item, "isoformat"):
            item = item.isoformat()
        result[column.key] = item
    return result


async def estimate_view(db, estimate):
    items = (
        await db.scalars(
            select(EstimateItem)
            .where(
                EstimateItem.estimate_id == estimate.id,
                EstimateItem.workshop_id == estimate.workshop_id,
            )
            .order_by(EstimateItem.id)
        )
    ).all()
    return {**record(estimate), "items": [record(item) for item in items]}


async def job_views(db, jobs, wid):
    if not jobs:
        return []
    customer_ids, device_ids, job_ids = (
        [j.customer_id for j in jobs],
        [j.device_id for j in jobs],
        [j.id for j in jobs],
    )
    customers = {
        r.id: r
        for r in (
            await db.scalars(
                select(Customer).where(Customer.workshop_id == wid, Customer.id.in_(customer_ids))
            )
        ).all()
    }
    devices = {
        r.id: r
        for r in (
            await db.scalars(
                select(Device).where(Device.workshop_id == wid, Device.id.in_(device_ids))
            )
        ).all()
    }
    tasks = (
        await db.scalars(
            select(JobTask)
            .where(JobTask.workshop_id == wid, JobTask.job_id.in_(job_ids))
            .order_by(JobTask.sequence)
        )
    ).all()
    estimates = (
        await db.scalars(
            select(Estimate).where(Estimate.workshop_id == wid, Estimate.job_id.in_(job_ids))
        )
    ).all()
    items = (
        await db.scalars(
            select(EstimateItem).where(
                EstimateItem.workshop_id == wid,
                EstimateItem.estimate_id.in_([e.id for e in estimates]),
            )
        )
    ).all()
    estimate_map = {
        e.job_id: {**record(e), "items": [record(i) for i in items if i.estimate_id == e.id]}
        for e in estimates
    }
    return [
        {
            **record(j),
            "customer": record(customers[j.customer_id]),
            "device": record(devices[j.device_id]),
            "tasks": [record(t) for t in tasks if t.job_id == j.id],
            "estimate": estimate_map.get(j.id),
        }
        for j in jobs
    ]
