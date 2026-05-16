# 🎓 StudentAI — Vignan's University Academic Assistant

> An AI-powered academic companion for Vignan's University students built with **Flask** and **Google Gemini AI**.

---

## ✨ Features

| Feature | Description |
|--------|-------------|
| 💬 **AI Chat Assistant** | Ask anything — exams, policies, electives, deadlines, library |
| 📋 **Exam Schedule** | View upcoming mid & end semester exam dates and venues |
| ⏰ **Deadline Tracker** | Never miss a submission or hall ticket deadline |
| 📅 **Academic Calendar** | Full interactive calendar with holidays and events |
| 📚 **Course Viewer** | Browse enrolled courses with full syllabus details |
| 🔔 **Notifications** | Live alerts for urgent academic events |
| 📊 **Student Profile** | View CGPA, attendance, section, and enrolled electives |
| 🎓 **Elective Registration** | Register for available open electives via AI chat |
| 🎤 **Voice Assistant** | Talk to the AI using your microphone |
| 🌙 **Dark / Light Theme** | Toggle between dark and light modes |

---

## 🛠️ Tech Stack

- **Backend:** Python, Flask, Flask-CORS, Google Gemini AI (`google-generativeai`)
- **Frontend:** Vanilla HTML5, CSS3, JavaScript (no frameworks)
- **AI:** Google Gemini 1.5 Flash via Generative AI SDK
- **Auth:** Server-side session with Flask (roll number + password)

---

## 🚀 Getting Started

### Prerequisites
- Python 3.9+
- A [Google Gemini API Key](https://aistudio.google.com/app/apikey)

### 1. Clone the repository
```bash
git clone https://github.com/SriRajReddy374/studentai-vignan.git
cd studentai-vignan
```

### 2. Install dependencies
```bash
cd backend
pip install -r requirements.txt
```

### 3. Configure your API key
Create a `.env` file inside the `backend/` folder:
```env
GOOGLE_API_KEY=your_gemini_api_key_here
```

### 4. Run the application
```bash
python app.py
```

### 5. Open in browser
```
http://localhost:5000
```

---

## 🔐 Login Credentials

| Role | Username | Password |
|------|----------|----------|
| Student | Your Roll Number (e.g. `231FA18001`) | Your Registration Number (same as roll number by default) |

> 💡 Default password is your registration number. You can change it from the Profile page.

---

## 📁 Project Structure

```
studentai-vignan/
├── backend/
│   ├── app.py                  # Flask entry point
│   ├── requirements.txt        # Python dependencies
│   ├── ai_engine/
│   │   ├── intent_classifier.py
│   │   ├── response_generator.py
│   │   └── task_manager.py
│   ├── services/
│   │   ├── gemini_service.py
│   │   ├── calendar_service.py
│   │   └── notification_service.py
│   └── data/
│       ├── student_profiles.json
│       ├── exam_schedules.json
│       ├── electives.json
│       ├── deadlines.json
│       ├── policies.json
│       └── calendar_events.json
├── frontend/
│   ├── index.html              # Single-page app
│   ├── css/
│   │   ├── styles.css
│   │   └── views.css
│   └── js/
│       └── main.js
└── README.md
```

---

## 👨‍💻 Author

**Sri Raj Reddy**  
Vignan's Foundation for Science, Technology & Research  
GitHub: [@SriRajReddy374](https://github.com/SriRajReddy374)

---

## 📄 License

This project is for academic purposes at Vignan's University.

---

> ⚠️ **Note:** Never commit your `.env` file. It contains your API key and is excluded via `.gitignore`.
