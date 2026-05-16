"""
Calendar Service — Manages academic calendar data.
"""

import json
import os
from datetime import datetime


class CalendarService:
    def __init__(self, data_dir=None):
        if data_dir is None:
            data_dir = os.path.join(os.path.dirname(os.path.dirname(__file__)), 'data')
        self.data_dir = data_dir

    def get_events(self, event_type=None, month=None, year=None):
        events = self._load_json('calendar_events.json')
        exams = self._load_json('exam_schedules.json')

        # Add exams as calendar events
        for ex in exams:
            events.append({
                "id": ex["id"],
                "title": f"Exam: {ex['subject']}",
                "date": ex["date"],
                "end_date": None,
                "type": "examination",
                "color": "#f5576c",
                "description": f"{ex['time']} at {ex['venue']}"
            })

        # Add deadlines as calendar events
        deadlines = self._load_json('deadlines.json')
        for dl in deadlines:
            color_map = {"high": "#f5576c", "medium": "#feca57", "low": "#4facfe"}
            events.append({
                "id": dl["id"],
                "title": f"⏰ {dl['title']}",
                "date": dl["date"],
                "end_date": None,
                "type": "deadline",
                "color": color_map.get(dl["priority"], "#4facfe"),
                "description": dl["description"]
            })

        if event_type:
            events = [e for e in events if e["type"] == event_type]
        if month and year:
            events = [e for e in events if datetime.strptime(e["date"], "%Y-%m-%d").month == month and datetime.strptime(e["date"], "%Y-%m-%d").year == year]
        elif year:
            events = [e for e in events if datetime.strptime(e["date"], "%Y-%m-%d").year == year]

        events.sort(key=lambda x: x["date"])

        # Format for FullCalendar
        fc_events = []
        for e in events:
            fc_event = {
                "id": e["id"],
                "title": e["title"],
                "start": e["date"],
                "color": e.get("color", "#667eea"),
                "extendedProps": {
                    "type": e["type"],
                    "description": e.get("description", "")
                }
            }
            if e.get("end_date"):
                fc_event["end"] = e["end_date"]
            fc_events.append(fc_event)

        return fc_events

    def _load_json(self, filename):
        filepath = os.path.join(self.data_dir, filename)
        try:
            with open(filepath, 'r', encoding='utf-8') as f:
                return json.load(f)
        except (FileNotFoundError, json.JSONDecodeError):
            return []
