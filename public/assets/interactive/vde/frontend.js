const query = new URLSearchParams(location.search);
const en = query.get("lang") === "en";
document.documentElement.lang = en ? "en" : "es";
const t = (es, english) => (en ? english : es);
const find = (selector) => document.querySelector(selector);
const lab = find("#lab");
const fixed = find("#fixed");
const view = find("#view");
const controls = find("#controls");
const output = find("output");
const reset = find("#reset");
const text = (node, value) => {
  node.textContent = value;
};
const announce = (message) => text(output, message);
const button = (parent, name, click) => {
  const b = document.createElement("button");
  b.type = "button";
  text(b, name);
  b.onclick = click;
  parent.append(b);
  return b;
};
lab.setAttribute("aria-label", t("Ejercicio", "Exercise"));
text(
  find("span"),
  t("Aplicar la corrección y reiniciar", "Apply the fix and restart"),
);
text(reset, t("Reiniciar", "Reset"));

// Each click settles a pending read. Requests start together, without timers.
function readings(safe) {
  let revision = 10;
  const render = () =>
    text(
      view,
      t("Envío urgente", "Express shipping") +
        " · " +
        (revision === 12 ? "ON" : "OFF") +
        " · v" +
        revision,
    );
  render();
  announce(t("Dos consultas pendientes.", "Two reads pending."));
  for (const [id, version] of [
    ["A", 11],
    ["B", 12],
  ]) {
    let finish;
    const response = new Promise((resolve) => {
      finish = resolve;
    });
    const trigger = button(
      controls,
      t("Recibir ", "Receive ") + id + " · v" + version,
      () => {
        trigger.disabled = true;
        finish(version);
      },
    );
    response.then((next) => {
      if (!trigger.isConnected) return;
      const stale = next < revision;
      if (!safe || !stale) revision = next;
      render();
      announce(
        stale
          ? safe
            ? t(
                "Se descarta la respuesta antigua.",
                "Stale response discarded.",
              )
            : t(
                "La pantalla ha retrocedido a v11.",
                "The screen rolled back to v11.",
              )
          : t("Se aplica ", "Applied ") + id + ".",
      );
    });
  }
}

// A normalized VM. The mock service makes its own decision at click time.
function actions(safe) {
  let state = "PENDING";
  let requests = 0;
  const label = document.createElement("label");
  const permission = document.createElement("input");
  permission.type = "checkbox";
  permission.checked = true;
  label.append(permission, t(" Permitir retener", " Allow hold"));
  const status = document.createElement("p");
  view.append(label, status);
  const hold = button(view, t("Retener", "Hold"), () => {
    requests++;
    const ok = state === "PENDING" && permission.checked;
    if (ok) state = "HOLD";
    render();
    announce(
      (ok ? t("Retenida", "On hold") : t("Rechazada", "Rejected")) +
        t(" · Peticiones ", " · Requests ") +
        requests,
    );
    permission.focus();
  });
  function render() {
    text(status, "VM 42 · " + state);
    hold.hidden = !(safe && permission.checked && state === "PENDING");
  }
  permission.onchange = () => {
    render();
    announce(
      permission.checked
        ? t("Debe aparecer Retener.", "Hold should appear.")
        : t("La acción debe estar oculta.", "The action should be hidden."),
    );
  };
  button(
    controls,
    t("Retener desde otra sesión", "Hold in another session"),
    () => {
      state = "HOLD";
      announce(
        t(
          "El servidor cambió. La vista sigue pendiente de actualizar.",
          "Server state changed. The view is still stale.",
        ),
      );
    },
  );
  render();
  announce(
    t(
      "Con permiso y estado PENDING debe aparecer Retener.",
      "With permission and PENDING, Hold should appear.",
    ),
  );
}

function submit(safe) {
  const form = document.createElement("form");
  const input = document.createElement("input");
  input.type = "text";
  input.required = true;
  input.maxLength = 60;
  input.value = t("Primer borrador", "First draft");
  input.setAttribute("aria-label", t("Mensaje", "Message"));
  form.append(input);
  const send = button(form, t("Enviar", "Send"), null);
  send.type = "submit";
  const counter = document.createElement("p");
  view.append(form, counter);
  let attempts = 0,
    accepted = 0,
    edits = 0;
  const pending = [];
  input.oninput = () => edits++;
  const succeed = button(controls, t("Confirmar", "Confirm"), () =>
    settle(true),
  );
  const fail = button(controls, t("Simular error", "Fail request"), () =>
    settle(false),
  );
  function render() {
    send.disabled = safe && pending.length > 0;
    succeed.disabled = fail.disabled = !pending.length;
    text(
      counter,
      t("Envíos ", "Requests ") +
        attempts +
        t(" · Pendientes ", " · Pending ") +
        pending.length +
        t(" · Aceptados ", " · Accepted ") +
        accepted,
    );
  }
  form.onsubmit = (event) => {
    event.preventDefault();
    if ((safe && pending.length) || !input.value.trim()) return;
    pending.push({ value: input.value, edits });
    attempts++;
    render();
    announce(
      t(
        "Esperando respuesta. Puedes seguir escribiendo.",
        "Waiting for a reply. You can keep typing.",
      ),
    );
  };
  function settle(ok) {
    const sent = pending.shift();
    if (!sent) return;
    if (ok) {
      accepted++;
      if (!safe || edits === sent.edits) input.value = "";
    }
    render();
    announce(
      (ok ? t("Confirmado · ", "Confirmed · ") : t("Error · ", "Failed · ")) +
        sent.value,
    );
    input.focus();
  }
  render();
  announce(
    t("Enter también envía el formulario.", "Enter also submits the form."),
  );
}

const labs = [
  [
    "reads",
    t("Respuestas", "Responses"),
    t("¿Qué revisión se queda en pantalla?", "Which revision stays on screen?"),
    t(
      "Recibe B y después A. El interruptor debe seguir encendido en v12.",
      "Receive B, then A. The switch should stay on at v12.",
    ),
    readings,
  ],
  [
    "actions",
    t("Permisos", "Permissions"),
    t("La acción que falta", "The missing action"),
    t(
      "Cambia el permiso. Con la corrección activa, retén la VM desde otra sesión y pulsa Retener aquí.",
      "Toggle permission. With the fix on, hold the VM in another session, then press Hold here.",
    ),
    actions,
  ],
  [
    "submit",
    t("Formulario", "Form"),
    t("Dos envíos y una respuesta tardía", "Two submissions and a late reply"),
    t(
      "Pulsa Enter dos veces, edita el texto y confirma. Debe salir una petición y conservarse la edición.",
      "Press Enter twice, edit the draft and confirm. Expect one request and keep your edit.",
    ),
    submit,
  ],
];
for (const [id, name] of labs) lab.add(new Option(name, id));
lab.value = labs.some(([id]) => query.get("case") === id)
  ? query.get("case")
  : "reads";
function start() {
  const [, , heading, guide, run] = labs[lab.selectedIndex];
  text(find("h1"), heading);
  text(find("#guide"), guide);
  controls.replaceChildren();
  view.replaceChildren();
  run(fixed.checked);
}
lab.onchange = fixed.onchange = reset.onclick = start;
start();
