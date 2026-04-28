const form = document.querySelector("#task-form");
const input = document.querySelector("#task-input");
const taskList = document.querySelector("#task-list");
const emptyState = document.querySelector("#empty-state");
const completedCount = document.querySelector("#completed-count");
const totalCount = document.querySelector("#total-count");
const progressBar = document.querySelector("#progress-bar");
const progressPercent = document.querySelector("#progress-percent");
const resetButton = document.querySelector("#reset-button");

const starterTasks = [
  { id: crypto.randomUUID(), title: "Review the launch checklist", completed: true },
  { id: crypto.randomUUID(), title: "Invite teammates to the workspace", completed: false },
  { id: crypto.randomUUID(), title: "Record a quick product demo", completed: false },
];

let tasks = [...starterTasks];

function renderTasks() {
  taskList.innerHTML = "";

  tasks.forEach((task) => {
    const item = document.createElement("li");
    item.className = `task-item${task.completed ? " completed" : ""}`;

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = task.completed;
    checkbox.setAttribute("aria-label", `Mark ${task.title} as complete`);
    checkbox.addEventListener("change", () => {
      tasks = tasks.map((currentTask) =>
        currentTask.id === task.id
          ? { ...currentTask, completed: checkbox.checked }
          : currentTask,
      );
      renderTasks();
    });

    const title = document.createElement("span");
    title.className = "task-title";
    title.textContent = task.title;

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "remove-task";
    removeButton.textContent = "Remove";
    removeButton.addEventListener("click", () => {
      tasks = tasks.filter((currentTask) => currentTask.id !== task.id);
      renderTasks();
    });

    item.append(checkbox, title, removeButton);
    taskList.append(item);
  });

  updateSummary();
}

function updateSummary() {
  const total = tasks.length;
  const complete = tasks.filter((task) => task.completed).length;
  const percentComplete = total === 0 ? 0 : Math.round((complete / total) * 100);

  completedCount.textContent = complete;
  totalCount.textContent = total;
  progressBar.style.setProperty("--progress", `${percentComplete}%`);
  progressBar.setAttribute("aria-valuenow", percentComplete);
  progressPercent.textContent = `${percentComplete}%`;
  emptyState.hidden = total > 0;
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const title = input.value.trim();

  if (!title) {
    input.focus();
    return;
  }

  tasks = [...tasks, { id: crypto.randomUUID(), title, completed: false }];
  input.value = "";
  renderTasks();
  input.focus();
});

resetButton.addEventListener("click", () => {
  tasks = starterTasks.map((task) => ({ ...task, id: crypto.randomUUID() }));
  renderTasks();
  input.focus();
});

renderTasks();
