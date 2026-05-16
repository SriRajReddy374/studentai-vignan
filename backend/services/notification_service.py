"""
Notification Service — Generates personalized notifications for students.
"""

import json
import os
from datetime import datetime


class NotificationService:
    def __init__(self, data_dir=None):
        if data_dir is None:
            data_dir = os.path.join(os.path.dirname(os.path.dirname(__file__)), 'data')
        self.data_dir = data_dir
        self.dismissed = set()

    def get_notifications(self, student=None):
        today = datetime.now().date()
        notifications = []
        
        # Deadline notifications
        deadlines = self._load_json('deadlines.json')
        for dl in deadlines:
            dl_date = datetime.strptime(dl["date"], "%Y-%m-%d").date()
            days = (dl_date - today).days
            if 0 <= days <= 7 and dl["id"] not in self.dismissed:
                notifications.append({
                    "id": f"NOTIF-{dl['id']}",
                    "title": dl["title"],
                    "message": f"Due in {days} day(s) — {dl['description']}",
                    "urgency": "urgent" if days <= 2 else ("warning" if days <= 5 else "info"),
                    "date": dl["date"],
                    "days_remaining": days,
                    "category": dl["category"],
                    "icon": "⏰" if days <= 2 else "📅"
                })

        # Exam notifications
        exams = self._load_json('exam_schedules.json')
        enrolled = student.get("enrolled_courses", []) if student else []
        for ex in exams:
            ex_date = datetime.strptime(ex["date"], "%Y-%m-%d").date()
            days = (ex_date - today).days
            if 0 <= days <= 14 and (not enrolled or ex["code"] in enrolled):
                nid = f"NOTIF-{ex['id']}"
                if nid not in self.dismissed:
                    notifications.append({
                        "id": nid,
                        "title": f"Exam: {ex['subject']}",
                        "message": f"{ex['date']} at {ex['time']} — {ex['venue']}",
                        "urgency": "urgent" if days <= 3 else ("warning" if days <= 7 else "info"),
                        "date": ex["date"],
                        "days_remaining": days,
                        "category": "examination",
                        "icon": "📝"
                    })

        # Calendar event notifications
        events = self._load_json('calendar_events.json')
        for ev in events:
            ev_date = datetime.strptime(ev["date"], "%Y-%m-%d").date()
            days = (ev_date - today).days
            if 0 <= days <= 5 and ev["type"] == "event":
                nid = f"NOTIF-{ev['id']}"
                if nid not in self.dismissed:
                    notifications.append({
                        "id": nid,
                        "title": ev["title"],
                        "message": f"Happening on {ev['date']} — {ev['description']}",
                        "urgency": "info",
                        "date": ev["date"],
                        "days_remaining": days,
                        "category": "event",
                        "icon": "🎉"
                    })

        notifications.sort(key=lambda x: ({"urgent":0,"warning":1,"info":2}[x["urgency"]], x["date"]))
        return notifications

    def dismiss(self, notification_id):
        self.dismissed.add(notification_id.replace("NOTIF-", ""))
        return True

    def get_count(self, student=None):
        return len(self.get_notifications(student))

    def _load_json(self, filename):
        filepath = os.path.join(self.data_dir, filename)
        try:
            with open(filepath, 'r', encoding='utf-8') as f:
                return json.load(f)
        except (FileNotFoundError, json.JSONDecodeError):
            return []
