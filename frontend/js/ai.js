/* =============================================
   ai.js — AI Chat Logic (Gemini via Backend)
   ============================================= */

let pendingImageData = null; // { data: base64, mime_type: string }
let userAvatarLetter = "U";

document.addEventListener("DOMContentLoaded", () => {
  const user = getUser();
  if (user?.name) {
    userAvatarLetter = user.name[0]?.toUpperCase() || "U";
  }
});

// ---- SEND MESSAGE ----
async function sendMessage() {
  const inputEl = document.getElementById("chat-input");
  const sendBtn = document.getElementById("send-btn");
  const message = inputEl?.value?.trim();

  if (!message && !pendingImageData) return;

  // Render user bubble
  appendUserBubble(message, pendingImageData);

  // Clear input
  if (inputEl) {
    inputEl.value = "";
    inputEl.style.height = "auto";
  }

  const imgPayload = pendingImageData ? { ...pendingImageData } : null;
  pendingImageData = null;
  removeImage();

  if (sendBtn) sendBtn.disabled = true;

  // Show typing indicator
  const typingId = showTyping();

  try {
    const body = { message };
    if (imgPayload) body.file = imgPayload;

    const res = await fetch(`${API_BASE}/api/ai/chat`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify(body),
    });

    const data = await res.json();
    removeTyping(typingId);

    if (res.ok && data.success) {
      appendAIBubble(data.reply);
    } else {
      appendAIBubble(
        `⚠️ Error: ${data.message || "Failed to get AI response."}`
      );
    }
  } catch (err) {
    removeTyping(typingId);
    appendAIBubble(
      "⚠️ Cannot reach the server. Make sure backend is running and deployed."
    );
    console.error("AI chat error:", err);
  } finally {
    if (sendBtn) sendBtn.disabled = false;
    if (inputEl) inputEl.focus();
  }
}

// ---- KEYBOARD HANDLER ----
function handleChatKey(e) {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
}

// ---- TEXTAREA AUTO RESIZE ----
function autoResizeTextarea(el) {
  el.style.height = "auto";
  el.style.height = Math.min(el.scrollHeight, 120) + "px";
}

// ---- IMAGE UPLOAD ----
function handleImageUpload(e) {
  const file = e.target.files?.[0];
  if (!file) return;

  if (!file.type.startsWith("image/")) {
    alert("Only image files are supported.");
    return;
  }

  const maxSize = 2 * 1024 * 1024; // 2MB
  if (file.size > maxSize) {
    alert("Image too large. Max size is 2MB.");
    return;
  }

  const reader = new FileReader();
  reader.onload = (ev) => {
    const base64Full = ev.target.result; // data:image/jpeg;base64,....
    const base64Data = base64Full.split(",")[1];

    pendingImageData = {
      data: base64Data,
      mime_type: file.type,
    };

    // Show preview
    const previewArea = document.getElementById("img-preview-area");
    const previewImg = document.getElementById("img-preview");
    if (previewArea) previewArea.classList.remove("hidden");
    if (previewImg) previewImg.src = base64Full;
  };

  reader.readAsDataURL(file);
  e.target.value = ""; // Reset input so same file can be re-selected
}

function removeImage() {
  pendingImageData = null;
  const previewArea = document.getElementById("img-preview-area");
  const previewImg = document.getElementById("img-preview");
  if (previewArea) previewArea.classList.add("hidden");
  if (previewImg) previewImg.src = "";
}

// ---- BUBBLE RENDERERS ----
function appendUserBubble(text, imgData) {
  const container = document.getElementById("chat-messages");
  if (!container) return;

  let content = "";
  if (imgData) {
    content += `<img src="data:${imgData.mime_type};base64,${imgData.data}" class="bubble-img" alt="Uploaded image" /><br/>`;
  }
  if (text) {
    content += escapeHtmlAI(text).replace(/\n/g, "<br/>");
  }

  const bubble = document.createElement("div");
  bubble.className = "chat-bubble user-bubble";
  bubble.innerHTML = `
    <div class="bubble-avatar">${userAvatarLetter}</div>
    <div class="bubble-text">${content}</div>
  `;
  container.appendChild(bubble);
  scrollToBottom(container);
}

function appendAIBubble(text) {
  const container = document.getElementById("chat-messages");
  if (!container) return;

  const formatted = formatAIText(text);

  const bubble = document.createElement("div");
  bubble.className = "chat-bubble ai-bubble";
  bubble.innerHTML = `
    <div class="bubble-avatar">🤖</div>
    <div class="bubble-text">${formatted}</div>
  `;
  container.appendChild(bubble);
  scrollToBottom(container);
}

function showTyping() {
  const container = document.getElementById("chat-messages");
  if (!container) return null;

  const id = "typing-" + Date.now();
  const bubble = document.createElement("div");
  bubble.className = "chat-bubble ai-bubble typing-bubble";
  bubble.id = id;
  bubble.innerHTML = `
    <div class="bubble-avatar">🤖</div>
    <div class="bubble-text">
      <div class="dot"></div>
      <div class="dot"></div>
      <div class="dot"></div>
    </div>
  `;
  container.appendChild(bubble);
  scrollToBottom(container);
  return id;
}

function removeTyping(id) {
  if (!id) return;
  const el = document.getElementById(id);
  if (el) el.remove();
}

// ---- HELPERS ----
function scrollToBottom(container) {
  setTimeout(() => {
    container.scrollTop = container.scrollHeight;
  }, 50);
}

function escapeHtmlAI(str) {
  const div = document.createElement("div");
  div.appendChild(document.createTextNode(str));
  return div.innerHTML;
}

function formatAIText(text) {
  // Convert markdown-like to HTML
  let html = escapeHtmlAI(text);

  // Bold: **text**
  html = html.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");

  // Italic: *text*
  html = html.replace(/\*(.*?)\*/g, "<em>$1</em>");

  // Code: `code`
  html = html.replace(
    /`([^`]+)`/g,
    '<code style="background:rgba(255,255,255,0.1);padding:2px 5px;border-radius:4px;font-family:monospace;font-size:13px;">$1</code>'
  );

  // Newlines to <br>
  html = html.replace(/\n/g, "<br/>");

  return html;
}
