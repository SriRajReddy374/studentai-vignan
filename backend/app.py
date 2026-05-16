"""
Student Support Agent - Flask Backend
With login/session/logout/change-password using registration number as credentials
"""

from flask import Flask, request, jsonify, send_from_directory, session
from flask_cors import CORS
import os
import json

from ai_engine.intent_classifier import IntentClassifier
from ai_engine.response_generator import ResponseGenerator
from ai_engine.task_manager import TaskManager
from services.notification_service import NotificationService
from services.calendar_service import CalendarService
from services.gemini_service import GeminiService

app = Flask(__name__, static_folder='../frontend', static_url_path='')
app.secret_key = 'vignan_studentai_secret_2026'   # required for session
CORS(app, supports_credentials=True)

data_dir = os.path.join(os.path.dirname(__file__), 'data')
classifier = IntentClassifier()
gemini_service = GeminiService()
responder = ResponseGenerator(data_dir, gemini_service=gemini_service)
task_manager = TaskManager()
notif_service = NotificationService(data_dir)
calendar_service = CalendarService(data_dir)

# ── Load all student profiles ──────────────────────────────────────────────────
with open(os.path.join(data_dir, 'student_profiles.json'), 'r', encoding='utf-8') as f:
    students = json.load(f)

# Build a fast lookup by roll_number (username)
students_by_roll = {s['roll_number']: s for s in students}


def get_current_student():
    """Return the student dict for the currently logged-in session, or None."""
    roll = session.get('roll_number')
    if not roll:
        return None
    return students_by_roll.get(roll)


def save_profiles():
    """Persist any in-memory changes (e.g. password change) back to disk."""
    with open(os.path.join(data_dir, 'student_profiles.json'), 'w', encoding='utf-8') as f:
        json.dump(students, f, indent=2)


# ── Static files ────────────────────────────────────────────────────────────────

@app.route('/')
def index():
    return send_from_directory(app.static_folder, 'index.html')


@app.route('/<path:path>')
def static_files(path):
    return send_from_directory(app.static_folder, path)


# ── Auth endpoints ──────────────────────────────────────────────────────────────

@app.route('/api/login', methods=['POST'])
def login():
    data = request.get_json()
    roll = (data.get('roll_number') or '').strip().upper()
    password = (data.get('password') or '').strip()

    student = students_by_roll.get(roll)
    if not student:
        return jsonify({"success": False, "message": "Registration number not found."})

    if student.get('password') != password:
        return jsonify({"success": False, "message": "Incorrect password."})

    # Store roll in server-side session
    session['roll_number'] = student['roll_number']
    return jsonify({"success": True, "message": "Login successful."})


@app.route('/api/logout', methods=['POST'])
def logout():
    session.clear()
    return jsonify({"success": True})


@app.route('/api/change-password', methods=['POST'])
def change_password():
    student = get_current_student()
    if not student:
        return jsonify({"success": False, "message": "Not logged in."}), 401

    data = request.get_json()
    old_pw = (data.get('old_password') or '').strip()
    new_pw = (data.get('new_password') or '').strip()

    if student.get('password') != old_pw:
        return jsonify({"success": False, "message": "Current password is incorrect."})
    if not new_pw or len(new_pw) < 4:
        return jsonify({"success": False, "message": "New password must be at least 4 characters."})

    student['password'] = new_pw
    save_profiles()
    return jsonify({"success": True, "message": "Password changed successfully."})


# ── Student profile ─────────────────────────────────────────────────────────────

@app.route('/api/student/profile', methods=['GET'])
def get_profile():
    student = get_current_student()
    if not student:
        return jsonify({"error": "Not authenticated"}), 401
    # Never send password to client
    safe = {k: v for k, v in student.items() if k != 'password'}
    return jsonify(safe)


# ── Chat ────────────────────────────────────────────────────────────────────────

@app.route('/api/chat', methods=['POST'])
def chat():
    if not get_current_student():
        return jsonify({"error": "Not authenticated"}), 401

    data = request.get_json()
    message = data.get('message', '').strip()
    if not message:
        return jsonify({"error": "Empty message"}), 400

    classification = classifier.classify(message)
    if classification["is_multi_step"]:
        task_id = task_manager.create_task(
            steps=classification["steps"],
            description=classification.get("step_description", "Multi-step task"),
            entities=classification["entities"]
        )
        step = task_manager.get_current_step(task_id)
        step_cls = {**classification, "intent": step["intent"]}
        response = responder.generate(step_cls, student=get_current_student())
        progress = task_manager.get_task_progress(task_id)
        response["task"] = progress
        response["task_id"] = task_id
        task_manager.advance_task(task_id, response)
        next_step = task_manager.get_current_step(task_id)
        if next_step:
            response["next_step"] = {
                "intent": next_step["intent"],
                "message": f"Step {next_step['step_number']}/{next_step['total_steps']}: Ready?"
            }
        return jsonify(response)

    response = responder.generate(classification, student=get_current_student())
    response["classification"] = {
        "intent": classification["intent"],
        "confidence": classification["confidence"]
    }
    return jsonify(response)


@app.route('/api/chat/continue', methods=['POST'])
def chat_continue():
    if not get_current_student():
        return jsonify({"error": "Not authenticated"}), 401

    data = request.get_json()
    task_id = data.get('task_id')
    message = data.get('message', '').strip()
    task = task_manager.get_task(task_id)
    if not task:
        return jsonify({"error": "Task not found"}), 404

    step = task_manager.get_current_step(task_id)
    if not step:
        return jsonify({"message": "Task completed", "status": "completed"})

    if message:
        classification = classifier.classify(message)
    else:
        classification = {
            "intent": step["intent"],
            "entities": step["entities"],
            "original_message": message,
            "is_multi_step": False,
            "steps": [],
            "confidence": 1.0
        }
    classification["intent"] = step["intent"]
    response = responder.generate(classification, student=get_current_student())
    response["task"] = task_manager.get_task_progress(task_id)
    task_manager.advance_task(task_id, response)
    return jsonify(response)


# ── Other API endpoints ─────────────────────────────────────────────────────────

@app.route('/api/calendar', methods=['GET'])
def get_calendar():
    event_type = request.args.get('type')
    month = request.args.get('month', type=int)
    year = request.args.get('year', type=int)
    return jsonify(calendar_service.get_events(event_type, month, year))


@app.route('/api/notifications', methods=['GET'])
def get_notifications():
    student = get_current_student()
    if not student:
        return jsonify({"error": "Not authenticated"}), 401
    notifications = notif_service.get_notifications(student)
    return jsonify({"notifications": notifications, "count": len(notifications)})


@app.route('/api/notifications/dismiss', methods=['POST'])
def dismiss_notification():
    data = request.get_json()
    nid = data.get('id')
    if nid:
        notif_service.dismiss(nid)
    return jsonify({"success": True})


@app.route('/api/exams', methods=['GET'])
def get_exams():
    exams = responder.exams
    semester = request.args.get('semester', type=int)
    if semester:
        exams = [e for e in exams if e["semester"] == semester]
    return jsonify(exams)


@app.route('/api/deadlines', methods=['GET'])
def get_deadlines():
    return jsonify(responder.deadlines)


@app.route('/api/electives', methods=['GET'])
def get_electives():
    return jsonify(responder.electives)


@app.route('/api/register-elective', methods=['POST'])
def register_elective():
    student = get_current_student()
    if not student:
        return jsonify({"error": "Not authenticated"}), 401

    data = request.get_json()
    code = data.get('code')
    for e in responder.electives:
        if e["code"] == code:
            avail = e["capacity"] - e["enrolled"]
            if avail <= 0:
                return jsonify({"success": False, "message": "Course is full"})
            missing = [p for p in e["prerequisites"] if p not in student.get("completed_courses", [])]
            if missing:
                return jsonify({"success": False, "message": f"Missing prerequisites: {', '.join(missing)}"})
            return jsonify({"success": True, "message": f"Registered for {e['name']}", "course": e})
    return jsonify({"success": False, "message": "Course not found"}), 404


if __name__ == '__main__':
    print("\n[*] Student Support Agent - Starting Server...")
    print("[*] Open http://localhost:5000 in your browser")
    print(f"[*] {len(students)} students loaded. Default password = registration number\n")
    app.run(debug=True, port=5000)
