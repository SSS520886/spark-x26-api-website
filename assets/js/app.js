/* Spark X2.6 API playground — static frontend (vanilla JS, no build step). */
(function () {
  "use strict";
  var MODEL_ID = "spark-x2.6-4b-abliterated";
  var LS_KEY = "spark_api_base_url";
  var baseInput = document.getElementById("base-url");
  var btnTest = document.getElementById("btn-test");
  var btnClear = document.getElementById("btn-clear-chat");
  var btnSend = document.getElementById("btn-send");
  var btnStop = document.getElementById("btn-stop");
  var chatBox = document.getElementById("chat");
  var input = document.getElementById("chat-input");
  var status = document.getElementById("conn-status");
  var messages = [];
  var controller = null;
  var streaming = false;

  function defaultBase() { return "http://127.0.0.1:18092"; }
  function getBase() { return (baseInput.value || "").trim().replace(/\/+$/, ""); }
  function setStatus(text, kind) { status.textContent = text; status.className = "conn-status" + (kind ? " " + kind : ""); }
  function escapeHtml(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function renderInline(text) { var esc = escapeHtml(text); return esc.replace(/`([^`]+)`/g, "<code>$1</code>"); }

  function addMessage(role, content) {
    var row = document.createElement("div");
    row.className = "msg " + role;
    var bubble = document.createElement("div");
    bubble.className = "msg-bubble";
    bubble.innerHTML = renderInline(content || "");
    row.appendChild(bubble);
    chatBox.appendChild(row);
    chatBox.scrollTop = chatBox.scrollHeight;
    return bubble;
  }
  function resetChat() {
    messages = [];
    chatBox.innerHTML = "";
    addMessage("system", "输入消息后开始对话；模型 ID：" + MODEL_ID + "。演示走流式接口，输出到自然停止为止。");
  }

  async function testConnection() {
    var base = getBase();
    if (!base) { setStatus("请先填写后端 Base URL。", "err"); return; }
    setStatus("正在连接 " + base + " …");
    try {
      var res = await fetch(base + "/v1/models", { headers: { "Accept": "application/json" } });
      if (!res.ok) throw new Error("HTTP " + res.status);
      var json = await res.json();
      var model = (json.data && json.data[0] && json.data[0].id) || (json.models && json.models[0] && (json.models[0].model || json.models[0].name)) || "";
      if (!model) throw new Error("响应中未找到模型 ID");
      setStatus("连接成功 · 模型 ID：" + model, "ok");
    } catch (e) {
      setStatus("连接失败：" + e.message + "（请确认后端已启动、地址正确，且浏览器允许跨域 / 非混合内容访问）", "err");
    }
  }

  async function send() {
    if (streaming) return;
    var content = (input.value || "").trim();
    var base = getBase();
    if (!content) return;
    if (!base) { setStatus("请先填写后端 Base URL 并测试连接。", "err"); return; }
    messages.push({ role: "user", content: content });
    addMessage("user", content);
    input.value = "";
    var bubble = addMessage("assistant", "");
    bubble.classList.add("streaming");
    var assistantText = "";
    streaming = true;
    setControls(true);
    controller = new AbortController();
    try {
      var res = await fetch(base + "/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "text/event-stream" },
        body: JSON.stringify({ model: MODEL_ID, messages: messages, stream: true }),
        signal: controller.signal
      });
      if (!res.ok) {
        var errText = await res.text().catch(function () { return ""; });
        throw new Error("HTTP " + res.status + (errText ? " · " + errText.slice(0, 200) : ""));
      }
      var reader = res.body.getReader();
      var decoder = new TextDecoder("utf-8");
      var buffer = "";
      while (true) {
        var chunk = await reader.read();
        if (chunk.done) break;
        buffer += decoder.decode(chunk.value, { stream: true });
        var lines = buffer.split("\n");
        buffer = lines.pop();
        for (var i = 0; i < lines.length; i++) {
          var line = lines[i].trim();
          if (!line || line.indexOf("data: ") !== 0) continue;
          var payload = line.slice(6);
          if (payload === "[DONE]") { buffer = ""; break; }
          var json;
          try { json = JSON.parse(payload); } catch (_) { continue; }
          var choice = json.choices && json.choices[0];
          var delta = choice && choice.delta && choice.delta.content;
          if (delta) { assistantText += delta; bubble.innerHTML = renderInline(assistantText); chatBox.scrollTop = chatBox.scrollHeight; }
          if (choice && choice.finish_reason) { setStatus("生成结束 · finish_reason: " + choice.finish_reason, choice.finish_reason === "stop" ? "ok" : ""); }
        }
        if (payload === "[DONE]") break;
      }
      if (!assistantText) assistantText = "（模型未返回内容）";
      messages.push({ role: "assistant", content: assistantText });
    } catch (e) {
      if (e.name === "AbortError") { setStatus("已手动停止生成。", ""); if (assistantText) messages.push({ role: "assistant", content: assistantText }); }
      else { setStatus("请求失败：" + e.message, "err"); bubble.innerHTML = renderInline("请求失败：" + e.message); }
    } finally {
      bubble.classList.remove("streaming");
      streaming = false;
      controller = null;
      setControls(false);
      chatBox.scrollTop = chatBox.scrollHeight;
    }
  }
  function setControls(busy) { btnSend.disabled = busy; btnStop.disabled = !busy; btnTest.disabled = busy; }
  function stop() { if (controller) controller.abort(); }

  var saved = localStorage.getItem(LS_KEY);
  baseInput.value = saved || defaultBase();
  btnTest.addEventListener("click", testConnection);
  btnClear.addEventListener("click", resetChat);
  btnSend.addEventListener("click", send);
  btnStop.addEventListener("click", stop);
  baseInput.addEventListener("change", function () { localStorage.setItem(LS_KEY, getBase() || defaultBase()); });
  input.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } });

  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) { if (entry.isIntersecting) { entry.target.classList.add("in"); observer.unobserve(entry.target); } });
  }, { threshold: 0.12 });
  document.querySelectorAll(".reveal").forEach(function (el) { observer.observe(el); });
  resetChat();
})();
