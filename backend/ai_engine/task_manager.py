"""
Task Manager — Handles multi-step task orchestration.
"""


class TaskManager:
    def __init__(self):
        self.active_tasks = {}
        self.task_counter = 0

    def create_task(self, steps, description, entities=None):
        self.task_counter += 1
        task_id = f"TASK-{self.task_counter:04d}"
        self.active_tasks[task_id] = {
            "id": task_id,
            "steps": steps,
            "current_step": 0,
            "total_steps": len(steps),
            "description": description,
            "status": "in_progress",
            "entities": entities or {},
            "results": [],
            "awaiting_confirmation": False
        }
        return task_id

    def get_task(self, task_id):
        return self.active_tasks.get(task_id)

    def advance_task(self, task_id, step_result=None):
        task = self.active_tasks.get(task_id)
        if not task:
            return None
        if step_result:
            task["results"].append(step_result)
        task["current_step"] += 1
        if task["current_step"] >= task["total_steps"]:
            task["status"] = "completed"
        return task

    def get_current_step(self, task_id):
        task = self.active_tasks.get(task_id)
        if not task or task["status"] == "completed":
            return None
        return {
            "step_number": task["current_step"] + 1,
            "total_steps": task["total_steps"],
            "intent": task["steps"][task["current_step"]],
            "description": task["description"],
            "entities": task["entities"]
        }

    def cancel_task(self, task_id):
        task = self.active_tasks.get(task_id)
        if task:
            task["status"] = "cancelled"
        return task

    def set_awaiting_confirmation(self, task_id, awaiting=True):
        task = self.active_tasks.get(task_id)
        if task:
            task["awaiting_confirmation"] = awaiting

    def get_task_progress(self, task_id):
        task = self.active_tasks.get(task_id)
        if not task:
            return None
        return {
            "id": task_id,
            "description": task["description"],
            "current_step": task["current_step"] + 1,
            "total_steps": task["total_steps"],
            "status": task["status"],
            "progress_percent": int((task["current_step"] / task["total_steps"]) * 100)
        }
