"""
Response Generator — Builds natural language responses based on classified intents.
"""

import json
import os
from datetime import datetime


class ResponseGenerator:
    def __init__(self, data_dir=None, gemini_service=None):
        if data_dir is None:
            data_dir = os.path.join(os.path.dirname(os.path.dirname(__file__)), 'data')
        self.data_dir = data_dir
        self.gemini = gemini_service
        self._load_data()

    def _load_data(self):
        self.exams = self._load_json('exam_schedules.json')
        self.policies = self._load_json('policies.json')
        self.electives = self._load_json('electives.json')
        self.deadlines = self._load_json('deadlines.json')
        self.calendar = self._load_json('calendar_events.json')
        self.students = self._load_json('student_profiles.json')
        self.student = self.students[0] if self.students else {}

    def _load_json(self, filename):
        filepath = os.path.join(self.data_dir, filename)
        try:
            with open(filepath, 'r', encoding='utf-8') as f:
                return json.load(f)
        except (FileNotFoundError, json.JSONDecodeError):
            return []

    def generate(self, classification, student=None):
        if student:
            self.student = student
        intent = classification["intent"]
        entities = classification["entities"]
        handlers = {
            "exam_query": self._exam, "policy_query": self._policy,
            "elective_query": self._elective, "deadline_query": self._deadline,
            "calendar_query": self._calendar, "registration": self._register,
            "greeting": self._greeting, "help": self._help,
            "profile_query": self._profile, "notification_query": self._notif,
            "unknown": self._unknown
        }
        return handlers.get(intent, self._unknown)(entities, classification)

    def _exam(self, entities, cls):
        filtered = self.exams.copy()
        if "subject" in entities:
            filtered = [e for e in filtered if entities["subject"].lower() in e["subject"].lower()]
        if "course_codes" in entities:
            filtered = [e for e in filtered if e["code"] in entities["course_codes"]]
        if "semester" in entities:
            filtered = [e for e in filtered if e["semester"] == entities["semester"]]
        if not filtered:
            filtered = [e for e in self.exams if e["code"] in self.student.get("enrolled_courses", [])]
        if not filtered:
            filtered = self.exams
        cards = [{"type":"exam","title":e["subject"],"code":e["code"],"date":e["date"],"time":e["time"],"venue":e["venue"],"semester":f"Semester {e['semester']}","exam_type":e["type"],"syllabus":e.get("syllabus_units",[])} for e in filtered]
        if len(filtered)==1:
            e=filtered[0]
            text=f"📝 **{e['subject']}** ({e['code']})\n📅 Date: {e['date']}\n⏰ Time: {e['time']}\n📍 Venue: {e['venue']}\n📋 Type: {e['type']}"
            if e.get("syllabus_units"):
                text+="\n\n**Syllabus:**\n"+"\n".join(f"  {i+1}. {u}" for i,u in enumerate(e["syllabus_units"]))
        else:
            text=f"📝 Found **{len(filtered)} exam(s)**:"
        return {"text":text,"cards":cards,"suggestions":["Show syllabus","Exam rules","Study holidays","All deadlines"],"type":"exam"}

    def _policy(self, entities, cls):
        filtered = self.policies.copy()
        if "policy_category" in entities:
            filtered = [p for p in filtered if p["category"] == entities["policy_category"]]
        if not filtered:
            msg = cls["original_message"].lower()
            for p in self.policies:
                if p["category"] in msg or p["title"].lower() in msg:
                    filtered.append(p)
        if not filtered:
            filtered = self.policies
        cards = [{"type":"policy","title":p["title"],"category":p["category"],"summary":p["summary"],"details":p["details"],"last_updated":p["last_updated"]} for p in filtered]
        if len(filtered)==1:
            p=filtered[0]
            text=f"📋 **{p['title']}**\n\n{p['summary']}\n\n**Key Points:**\n"+"".join(f"• {d}\n" for d in p["details"])
        else:
            text=f"📋 Found **{len(filtered)} policies**:"
        return {"text":text,"cards":cards,"suggestions":["Attendance policy","Grading system","Leave policy","Exam rules"],"type":"policy"}

    def _elective(self, entities, cls):
        filtered = self.electives.copy()
        if "subject" in entities:
            filtered = [e for e in filtered if entities["subject"].lower() in e["name"].lower()]
        if "course_codes" in entities:
            filtered = [e for e in filtered if e["code"] in entities["course_codes"]]
        if "semester" in entities:
            filtered = [e for e in filtered if e["semester"] == entities["semester"]]
        if not filtered:
            filtered = self.electives
        cards = [{"type":"elective","title":e["name"],"code":e["code"],"credits":e["credits"],"instructor":e["instructor"],"schedule":e["schedule"],"capacity":e["capacity"],"enrolled":e["enrolled"],"available":e["capacity"]-e["enrolled"],"prerequisites":e["prerequisites"],"category":e["category"],"description":e["description"],"can_register":e["capacity"]-e["enrolled"]>0} for e in filtered]
        if len(filtered)==1:
            e=filtered[0]; avail=e["capacity"]-e["enrolled"]; st="🟢 Available" if avail>0 else "🔴 Full"
            text=f"📚 **{e['name']}** ({e['code']})\n👨‍🏫 {e['instructor']}\n📅 {e['schedule']}\n💳 {e['credits']} credits\n👥 {e['enrolled']}/{e['capacity']} ({st}, {avail} left)\n\n{e['description']}"
        else:
            text=f"📚 Found **{len(filtered)} elective(s)**:"
        return {"text":text,"cards":cards,"suggestions":["Register for elective","Show prerequisites","Semester 5 electives","Open electives"],"type":"elective"}

    def _deadline(self, entities, cls):
        today = datetime.now().date()
        filtered = []
        for dl in self.deadlines:
            dl_date = datetime.strptime(dl["date"], "%Y-%m-%d").date()
            dl["days_remaining"] = (dl_date - today).days
            if dl["days_remaining"] >= -1:
                filtered.append(dl)
        filtered.sort(key=lambda x: x["date"])
        if "time_reference" in entities:
            ref = entities["time_reference"]
            if ref=="this_week": filtered=[d for d in filtered if 0<=d["days_remaining"]<=7]
            elif ref=="next_week": filtered=[d for d in filtered if 7<d["days_remaining"]<=14]
            elif ref=="this_month": filtered=[d for d in filtered if 0<=d["days_remaining"]<=30]
        cards = [{"type":"deadline","title":dl["title"],"date":dl["date"],"days_remaining":dl["days_remaining"],"priority":dl["priority"],"description":dl["description"],"category":dl["category"],"urgency":"urgent" if dl["days_remaining"]<=3 else "soon" if dl["days_remaining"]<=7 else "normal"} for dl in filtered]
        urgent=[d for d in filtered if d["days_remaining"]<=3]
        text=f"⚠️ **{len(urgent)} urgent deadline(s)!** " if urgent else ""
        text+=f"📅 **{len(filtered)} upcoming deadlines**:"
        return {"text":text,"cards":cards,"suggestions":["This week's deadlines","Fee deadlines","Exam registration","All events"],"type":"deadline"}

    def _calendar(self, entities, cls):
        filtered = self.calendar.copy()
        msg = cls["original_message"].lower()
        if "holiday" in msg: filtered=[e for e in filtered if e["type"]=="holiday"]
        elif "exam" in msg: filtered=[e for e in filtered if e["type"]=="examination"]
        elif any(w in msg for w in ["event","fest","hackathon"]): filtered=[e for e in filtered if e["type"]=="event"]
        filtered.sort(key=lambda x: x["date"])
        cards = [{"type":"calendar","title":e["title"],"date":e["date"],"end_date":e.get("end_date"),"event_type":e["type"],"color":e["color"],"description":e["description"]} for e in filtered]
        text=f"🗓️ Found **{len(filtered)} event(s)** on the academic calendar:"
        return {"text":text,"cards":cards,"suggestions":["Holidays","Exam schedule","Upcoming events","Placement drives"],"type":"calendar"}

    def _register(self, entities, cls):
        target = None
        if "subject" in entities:
            for e in self.electives:
                if entities["subject"].lower() in e["name"].lower(): target=e; break
        if not target and "course_codes" in entities:
            for e in self.electives:
                if e["code"] in entities["course_codes"]: target=e; break
        if target:
            avail=target["capacity"]-target["enrolled"]
            if avail<=0:
                text=f"❌ **{target['name']}** is full ({target['enrolled']}/{target['capacity']}).\nWould you like alternatives?"
                cards=[{"type":"registration_failed","title":target["name"],"reason":"Full"}]
            else:
                missing=[p for p in target["prerequisites"] if p not in self.student.get("completed_courses",[])]
                if missing:
                    text=f"⚠️ Cannot register for **{target['name']}**.\nMissing prerequisites: {', '.join(missing)}"
                    cards=[{"type":"registration_blocked","title":target["name"],"missing_prereqs":missing}]
                else:
                    text=f"✅ Registered for **{target['name']}** ({target['code']})\n👨‍🏫 {target['instructor']}\n📅 {target['schedule']}\n💳 {target['credits']} credits\n\n_Simulated registration._"
                    cards=[{"type":"registration_success","title":target["name"],"code":target["code"],"instructor":target["instructor"],"schedule":target["schedule"],"credits":target["credits"]}]
        else:
            text='📝 Which elective would you like to register for?\n\nTry: "Register for Artificial Intelligence" or "Enroll in CS351"'
            cards=[]
        return {"text":text,"cards":cards,"suggestions":["Show electives","My courses","Elective policy"],"type":"registration"}

    def _greeting(self, entities, cls):
        name=self.student.get("name","Student").split()[0]
        text=f"👋 Hello, **{name}**! I'm your Student Support Agent.\n\nI can help with:\n• 📝 Exam schedules\n• 📋 Academic policies\n• 📚 Electives & registration\n• 📅 Deadlines & calendar\n• 🔔 Notifications\n\nWhat would you like to know?"
        return {"text":text,"cards":[],"suggestions":["Exam schedule","Upcoming deadlines","Available electives","My profile"],"type":"greeting"}

    def _help(self, entities, cls):
        text="🤖 **Help Guide**\n\n"
        text+='**Exams:** "When is my DSA exam?" · "Exam schedule semester 4"\n'
        text+='**Policies:** "Attendance policy" · "Grading system"\n'
        text+='**Electives:** "Available electives" · "Register for AI"\n'
        text+='**Deadlines:** "Upcoming deadlines" · "This week\'s deadlines"\n'
        text+='**Calendar:** "Academic calendar" · "Holidays"\n'
        text+='**Multi-step:** "Find electives and register"\n\n💡 _Ask naturally!_'
        return {"text":text,"cards":[],"suggestions":["Exam schedule","Attendance policy","Available electives","Deadlines"],"type":"help"}

    def _profile(self, entities, cls):
        s=self.student
        if not s: return {"text":"❌ No profile found.","cards":[],"suggestions":["Help"],"type":"error"}
        text=f"👤 **{s['name']}**\n🆔 {s['roll_number']}\n🏛️ {s['department']}\n📅 Sem {s['semester']} (Year {s['year']})\n📊 CGPA: {s['cgpa']}\n📋 Attendance: {s['attendance_percentage']}%\n📧 {s['email']}\n\nCourses: {', '.join(s.get('enrolled_courses',[]))}"
        cards=[{"type":"profile","name":s["name"],"roll_number":s["roll_number"],"department":s["department"],"semester":s["semester"],"cgpa":s["cgpa"],"attendance":s["attendance_percentage"]}]
        return {"text":text,"cards":cards,"suggestions":["My exams","My deadlines","Register elective"],"type":"profile"}

    def _notif(self, entities, cls):
        today=datetime.now().date()
        notifs=[]
        for dl in self.deadlines:
            days=(datetime.strptime(dl["date"],"%Y-%m-%d").date()-today).days
            if 0<=days<=7:
                notifs.append({"type":"notification","title":dl["title"],"message":f"Due in {days} day(s)","urgency":"urgent" if days<=2 else "warning","date":dl["date"],"category":dl["category"]})
        for ex in self.exams:
            days=(datetime.strptime(ex["date"],"%Y-%m-%d").date()-today).days
            if 0<=days<=14:
                notifs.append({"type":"notification","title":f"Exam: {ex['subject']}","message":f"{ex['date']} at {ex['time']}","urgency":"warning" if days<=5 else "info","date":ex["date"],"category":"exam"})
        notifs.sort(key=lambda x:x["date"])
        text=f"🔔 **{len(notifs)} notification(s)**:" if notifs else "✅ No urgent notifications!"
        return {"text":text,"cards":notifs,"suggestions":["Deadlines","Exam schedule","Calendar"],"type":"notification"}

    def _unknown(self, entities, cls):
        query = cls.get("original_message", "")
        if self.gemini and self.gemini.enabled:
            ai_response = self.gemini.generate_response(query, self.student)
            if ai_response:
                return {
                    "text": ai_response,
                    "cards": [],
                    "suggestions": ["Help", "Exam schedule", "Deadlines"],
                    "type": "ai_response"
                }

        text="🤔 I didn't understand that. Try asking about:\n• Exams · Policies · Electives · Deadlines · Calendar\n\nExample: _\"When is my next exam?\"_"
        return {"text":text,"cards":[],"suggestions":["Help","Exam schedule","Deadlines","Electives"],"type":"unknown"}
