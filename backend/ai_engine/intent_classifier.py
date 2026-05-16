"""
Intent Classifier — NLP engine for the Student Support Agent.

Classifies student queries into intents using keyword matching,
fuzzy search, and context tracking. No external AI APIs required.
"""

import re
from difflib import SequenceMatcher


# Intent definitions with keywords and weights
INTENT_DEFINITIONS = {
    "exam_query": {
        "keywords": [
            "exam", "exams", "examination", "test", "midterm", "mid-term",
            "end semester", "endsem", "finals", "exam schedule", "exam date",
            "exam time", "exam venue", "hall", "syllabus", "paper",
            "question paper", "when is", "exam timetable", "timetable"
        ],
        "weight": 1.0,
        "description": "Questions about exam schedules, dates, venues, and syllabus"
    },
    "policy_query": {
        "keywords": [
            "policy", "policies", "rule", "rules", "regulation", "attendance",
            "grading", "grade", "grades", "cgpa", "gpa", "marks", "marking",
            "plagiarism", "cheating", "integrity", "leave", "absence",
            "minimum attendance", "condonation", "debarred", "passing",
            "internal assessment", "guidelines", "conduct"
        ],
        "weight": 1.0,
        "description": "Questions about academic policies, rules, and regulations"
    },
    "elective_query": {
        "keywords": [
            "elective", "electives", "optional", "course", "courses",
            "subject", "subjects", "credits", "credit", "prerequisite",
            "instructor", "professor", "teacher", "faculty", "open elective",
            "professional elective", "available courses", "choose",
            "which elective", "best elective", "seats", "capacity",
            "enrolled", "registration"
        ],
        "weight": 1.0,
        "description": "Questions about elective courses and registration"
    },
    "deadline_query": {
        "keywords": [
            "deadline", "deadlines", "due date", "due", "last date",
            "submission", "submit", "when to submit", "fee payment",
            "registration deadline", "upcoming", "pending", "important dates",
            "what's due", "overdue", "late", "fine"
        ],
        "weight": 1.0,
        "description": "Questions about upcoming deadlines and due dates"
    },
    "calendar_query": {
        "keywords": [
            "calendar", "academic calendar", "holiday", "holidays",
            "vacation", "semester start", "semester end", "event",
            "events", "fest", "symposium", "workshop", "seminar",
            "placement", "sports", "lecture", "hackathon", "break"
        ],
        "weight": 1.0,
        "description": "Questions about academic calendar and events"
    },
    "registration": {
        "keywords": [
            "register", "enroll", "sign up", "join", "add course",
            "drop course", "change elective", "swap", "register for",
            "enroll in", "want to take", "can i register", "how to register"
        ],
        "weight": 1.2,
        "description": "Actions related to course registration"
    },
    "greeting": {
        "keywords": [
            "hello", "hi", "hey", "good morning", "good afternoon",
            "good evening", "howdy", "what's up", "sup", "yo",
            "greetings", "hola", "namaste"
        ],
        "weight": 0.8,
        "description": "Greeting messages"
    },
    "help": {
        "keywords": [
            "help", "what can you do", "features", "capabilities",
            "how to use", "guide", "assist", "support", "options",
            "what do you know", "menu", "commands"
        ],
        "weight": 0.9,
        "description": "Help and feature inquiries"
    },
    "profile_query": {
        "keywords": [
            "my profile", "my details", "my courses", "my attendance",
            "my cgpa", "my grades", "my information", "student info",
            "enrolled courses", "my electives", "about me", "my data"
        ],
        "weight": 1.0,
        "description": "Questions about student profile and personal academic data"
    },
    "notification_query": {
        "keywords": [
            "notification", "notifications", "alert", "alerts", "remind",
            "reminder", "reminders", "notify", "updates", "what's new"
        ],
        "weight": 1.0,
        "description": "Questions about notifications and reminders"
    }
}

# Multi-step intent patterns (compound queries)
MULTI_STEP_PATTERNS = [
    {
        "pattern": r"(find|show|list|search)\s+.*(elective|course).*\b(and|then|also)\b.*(register|enroll|sign up|join)",
        "steps": ["elective_query", "registration"],
        "description": "Find electives and register"
    },
    {
        "pattern": r"(register|enroll)\s+.*\b(and|then|also)\b.*(show|check|view)\s+.*(schedule|timetable|exam)",
        "steps": ["registration", "exam_query"],
        "description": "Register and check schedule"
    },
    {
        "pattern": r"(check|show|view)\s+.*(deadline|due).*\b(and|then|also)\b.*(register|submit|pay)",
        "steps": ["deadline_query", "registration"],
        "description": "Check deadlines and take action"
    },
    {
        "pattern": r"(check|show|view)\s+.*(exam|schedule).*\b(and|then|also)\b.*(syllabus|topic|unit)",
        "steps": ["exam_query", "exam_query"],
        "description": "Check exam and syllabus"
    }
]


class IntentClassifier:
    """Classifies student queries into intents using NLP techniques."""

    def __init__(self):
        self.context = {
            "last_intent": None,
            "last_entities": {},
            "conversation_history": [],
            "active_task": None
        }

    def classify(self, message):
        """
        Classify a message into an intent with confidence score.

        Returns:
            dict: {
                "intent": str,
                "confidence": float,
                "entities": dict,
                "is_multi_step": bool,
                "steps": list (if multi-step),
                "original_message": str
            }
        """
        message_lower = message.lower().strip()

        # Check for multi-step patterns first
        multi_step = self._check_multi_step(message_lower)
        if multi_step:
            entities = self._extract_entities(message_lower)
            result = {
                "intent": multi_step["steps"][0],
                "confidence": 0.9,
                "entities": entities,
                "is_multi_step": True,
                "steps": multi_step["steps"],
                "step_description": multi_step["description"],
                "original_message": message
            }
            self._update_context(result)
            return result

        # Score each intent
        scores = {}
        for intent_name, intent_def in INTENT_DEFINITIONS.items():
            score = self._calculate_score(message_lower, intent_def)
            if score > 0:
                scores[intent_name] = score

        # Apply context boost
        if self.context["last_intent"] and self.context["last_intent"] in scores:
            scores[self.context["last_intent"]] *= 1.1  # 10% boost for context

        # Get best intent
        if scores:
            best_intent = max(scores, key=scores.get)
            confidence = min(scores[best_intent], 1.0)
        else:
            best_intent = "unknown"
            confidence = 0.0

        # Extract entities
        entities = self._extract_entities(message_lower)

        result = {
            "intent": best_intent,
            "confidence": confidence,
            "entities": entities,
            "is_multi_step": False,
            "steps": [],
            "original_message": message
        }

        self._update_context(result)
        return result

    def _calculate_score(self, message, intent_def):
        """Calculate intent score based on keyword matching."""
        score = 0
        keywords = intent_def["keywords"]
        weight = intent_def["weight"]

        for keyword in keywords:
            # Exact match
            if keyword in message:
                score += weight * (len(keyword.split()) * 0.5 + 0.5)
            else:
                # Fuzzy match
                words = message.split()
                for word in words:
                    similarity = SequenceMatcher(None, word, keyword).ratio()
                    if similarity > 0.75:
                        score += weight * similarity * 0.5

        return score

    def _check_multi_step(self, message):
        """Check if the message contains a multi-step request."""
        for pattern_def in MULTI_STEP_PATTERNS:
            if re.search(pattern_def["pattern"], message, re.IGNORECASE):
                return pattern_def
        return None

    def _extract_entities(self, message):
        """Extract entities like course codes, dates, department names."""
        entities = {}

        # Course codes (e.g., CS201, MA101)
        course_codes = re.findall(r'\b[A-Z]{2}\d{3}\b', message.upper())
        if course_codes:
            entities["course_codes"] = course_codes

        # Semester numbers
        semester_match = re.findall(r'semester\s*(\d)', message)
        if semester_match:
            entities["semester"] = int(semester_match[0])

        # Department names
        departments = {
            "computer science": "Computer Science",
            "cs": "Computer Science",
            "cse": "Computer Science",
            "electronics": "Electronics",
            "ece": "Electronics",
            "mechanical": "Mechanical Engineering",
            "mech": "Mechanical Engineering",
            "mathematics": "Mathematics",
            "math": "Mathematics",
            "management": "Management",
            "humanities": "Humanities"
        }
        for key, value in departments.items():
            if key in message:
                entities["department"] = value
                break

        # Subject names (partial matching)
        subject_keywords = {
            "data structures": "Data Structures & Algorithms",
            "dsa": "Data Structures & Algorithms",
            "operating system": "Operating Systems",
            "os": "Operating Systems",
            "database": "Database Management Systems",
            "dbms": "Database Management Systems",
            "computer network": "Computer Networks",
            "networks": "Computer Networks",
            "cn": "Computer Networks",
            "machine learning": "Machine Learning",
            "ml": "Machine Learning",
            "software engineering": "Software Engineering",
            "ai": "Artificial Intelligence",
            "artificial intelligence": "Artificial Intelligence",
            "cloud": "Cloud Computing",
            "cybersecurity": "Cybersecurity Fundamentals",
            "cyber security": "Cybersecurity Fundamentals",
            "data science": "Data Science & Analytics",
            "iot": "Internet of Things",
            "nlp": "Natural Language Processing",
            "blockchain": "Blockchain Technology",
            "robotics": "Robotics & Automation"
        }
        for key, value in subject_keywords.items():
            if key in message:
                entities["subject"] = value
                break

        # Date references
        date_words = {
            "today": "today",
            "tomorrow": "tomorrow",
            "this week": "this_week",
            "next week": "next_week",
            "this month": "this_month",
            "next month": "next_month"
        }
        for key, value in date_words.items():
            if key in message:
                entities["time_reference"] = value
                break

        # Category references (for policies)
        policy_categories = {
            "attendance": "attendance",
            "grading": "grading",
            "grade": "grading",
            "integrity": "integrity",
            "plagiarism": "integrity",
            "cheating": "integrity",
            "leave": "leave",
            "absence": "leave",
            "exam rule": "examination",
            "exam regulation": "examination",
            "elective registration": "electives",
            "elective policy": "electives"
        }
        for key, value in policy_categories.items():
            if key in message:
                entities["policy_category"] = value
                break

        return entities

    def _update_context(self, result):
        """Update conversation context for follow-up handling."""
        self.context["last_intent"] = result["intent"]
        self.context["last_entities"] = result["entities"]
        self.context["conversation_history"].append({
            "message": result["original_message"],
            "intent": result["intent"]
        })
        # Keep only last 10 messages in history
        if len(self.context["conversation_history"]) > 10:
            self.context["conversation_history"] = self.context["conversation_history"][-10:]

    def reset_context(self):
        """Reset conversation context."""
        self.context = {
            "last_intent": None,
            "last_entities": {},
            "conversation_history": [],
            "active_task": None
        }
