const en = new URLSearchParams(location.search).get("lang") === "en";
document.documentElement.lang = en ? "en" : "es";
const t = (es, english) => (en ? english : es);
document.querySelector("#intro").textContent = t(
  "VDE EN PRUEBAS",
  "TESTING VDE",
);
// Cada vista es un modelo didáctico local. No hay peticiones a servicios externos.
const root = document.querySelector("#controls");
const output = document.querySelector("output");
const element = (tag, text) => {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
};

function control(text, values) {
  const label = element("label", text);
  const reading = element("span", "");
  const range = typeof values[0] === "number";
  const field = document.createElement(range ? "input" : "select");
  if (range) {
    const [min, max, initial, step = 1] = values;
    Object.assign(field, { type: "range", min, max, step, value: initial });
  } else {
    values.forEach((value, i) => field.add(new Option(value, String(i))));
  }
  label.append(reading, field);
  root.append(label);
  return () => {
    reading.textContent = range ? " · " + field.value : "";
    return Number(field.value);
  };
}

function show(lines, explanation) {
  output.replaceChildren();
  for (const [label, value, max] of lines) {
    const row = element("div", label + " · " + value);
    row.className = "row";
    if (max) {
      const track = element("div", "");
      const fill = element("div", "");
      track.className = "track";
      fill.className = "fill";
      fill.style.width = (100 * value) / max + "%";
      track.append(fill);
      row.append(track);
    }
    output.append(row);
  }
  output.append(element("p", explanation));
}

const policies = [
  t("Ambas", "Both"),
  t("Sólo retener", "Hold only"),
  t("Sólo liberar", "Release only"),
  t("Ninguna", "Neither"),
];
const orders = ["ABBA", "AABB", "ABAB", "BAAB", "BABA", "BBAA"];
const labs = [
  [
    t("¿Qué pedido distingue los programas?", "Which order exposes the bug?"),
    [[t("Unidades solicitadas", "Quantity requested"), [1, 5, 2]]],
    (q) => {
      const normal = q > 3 ? 3 : 3 - q;
      const mutant = q > 3 ? 3 : 2;
      show(
        [
          [t("Saldo original", "Original balance"), normal, 3],
          [t("Resta fija", "Fixed debit"), mutant, 3],
        ],
        q > 3
          ? t(
              "Ambos rechazan el pedido. La resta nunca se ejecuta.",
              "Both reject the order. The subtraction never runs.",
            )
          : q === 1
            ? t(
                "Ambos descuentan una unidad. Prueba con dos o tres.",
                "Both subtract one. Try two or three.",
              )
            : t(
                "Defecto detectado. Las unidades reservadas y las disponibles suman ",
                "Bug detected. Available and reserved units add up to ",
              ) +
              (q + mutant) +
              t(
                " en la variante. Había tres.",
                " in the faulty version. We started with three.",
              ),
      );
    },
  ],
  [
    t("¿Se aprovecha la capacidad?", "Is the worker using its capacity?"),
    [
      [t("En cola", "Queued"), [0, 4, 2]],
      [t("Capacidad", "Capacity"), [0, 4, 3]],
      [t("Lote elegido", "Chosen batch"), [0, 4, 0]],
    ],
    (s, q, r) => {
      const fits = r <= s && r <= q;
      show(
        [
          [t("Lote elegido", "Chosen batch"), r, 4],
          [t("Lote esperado", "Expected batch"), Math.min(s, q), 4],
        ],
        !fits
          ? t(
              "Supera los límites. Los dos criterios lo rechazan.",
              "Over the limit. Both checks reject this batch.",
            )
          : r === s || r === q
            ? t(
                "Cumple ambos criterios. Se agota la cola o se llena el lote.",
                "Both checks pass. The queue is empty or the batch is full.",
              )
            : t(
                "Respeta los límites, pero deja capacidad y trabajo pendientes.",
                "Within limits, but both spare capacity and work remain.",
              ),
      );
    },
  ],
  [
    t("Dos respuestas para el interruptor", "Two responses for one switch"),
    [
      [t("Duración A (ms)", "Duration A (ms)"), [10, 900, 700, 10]],
      [t("Duración B (ms)", "Duration B (ms)"), [10, 900, 80, 10]],
    ],
    (a, b) => {
      const end = 100 + b;
      show(
        [
          [
            t(
              "Llega A · revisión 11 (ms)",
              "A arrives \u00b7 revision 11 (ms)",
            ),
            a,
            1000,
          ],
          [
            t(
              "Llega B · revisión 12 (ms)",
              "B arrives \u00b7 revision 12 (ms)",
            ),
            end,
            1000,
          ],
        ],
        t("B sale 100 ms después. ", "B starts 100 ms later. ") +
          (a === end
            ? t(
                "Empate en el reloj. El orden de ejecución decidirá la última escritura.",
                "Tied arrival times. Execution order decides the last write.",
              )
            : a > end
              ? t(
                  "A llega la última y apagaría el interruptor.",
                  "A arrives last and would turn the switch off.",
                )
              : t(
                  "B llega la última y lo deja encendido.",
                  "B arrives last and leaves the switch on.",
                )) +
          t(
            " Con revisiones se conserva la 12.",
            " Revision checks keep version 12.",
          ),
      );
    },
  ],
  [
    t("Acciones disponibles", "Available actions"),
    [
      [t("Estado", "State"), ["PENDING", "HOLD", "UNKNOWN"]],
      [t("Permiso", "Permission"), policies],
      [t("Vista", "View"), policies],
    ],
    (state, p, v) => {
      const action = [
        t("Retener", "Hold"),
        t("Liberar", "Release"),
        t("Ninguna", "Neither"),
      ][state];
      const allowed = (value) =>
        state < 2 && (value === 0 || value === state + 1);
      const needed = allowed(p) && allowed(v);
      show(
        [
          [
            t("Esperada", "Expected"),
            needed ? action : t("Ninguna", "Neither"),
          ],
          [
            t("Sin comprobar permiso", "Ignoring permissions"),
            allowed(v) ? action : t("Ninguna", "Neither"),
          ],
        ],
        needed
          ? t(
              "El menú vacío ocultaría una acción necesaria.",
              "An empty menu would hide a required action.",
            )
          : allowed(v)
            ? t(
                "La vista la habilita, pero el permiso la excluye.",
                "The view enables it, but permission is missing.",
              )
            : t(
                "En este caso ocultarlo todo también acertaría.",
                "Hiding everything would also work here.",
              ),
      );
    },
  ],
  [
    t("Una unidad, dos compradores", "One item, two buyers"),
    [
      [t("Orden", "Order"), orders],
      [
        t("Decisión", "Decision"),
        [
          t("Lectura inicial", "Initial read"),
          t("Paso indivisible", "Atomic step"),
        ],
      ],
      [t("Paso", "Step"), [0, 4, 3]],
    ],
    (index, safe, step) => {
      const order = orders[index];
      const reads = {};
      let stock = 1,
        sold = 0,
        message = t("Avanza hasta el paso cuatro.", "Advance to step four.");
      for (const buyer of order.slice(0, step)) {
        if (!(buyer in reads)) {
          reads[buyer] = stock;
          message = buyer + t(" lee ", " reads ") + stock + ".";
        } else if ((safe ? stock : reads[buyer]) > 0) {
          stock = 0;
          sold++;
          message = buyer + t(" reserva una unidad.", " reserves one unit.");
        } else message = buyer + t(" recibe un rechazo.", " is turned down.");
      }
      show(
        [
          [t("Disponibles", "Available"), stock, 2],
          [t("Reservas", "Reservations"), sold, 2],
        ],
        message +
          (sold > 1
            ? t(
                " Sobreventa. Había sólo una unidad.",
                " Oversold. Only one was available.",
              )
            : t(" Total contabilizado ", " Total accounted for ") +
              (stock + sold) +
              "."),
      );
    },
  ],
  [
    t("Después de perder la respuesta", "After losing the response"),
    [
      [
        t("Reintento", "Retry"),
        [
          t("Con otra clave", "New key"),
          t("Con la misma clave", "Same key"),
          t("Sólo consultar", "Query only"),
        ],
      ],
      [
        t("Pedido", "Order status"),
        [
          t("Vigente", "Active"),
          t("Cancelado", "Cancelled"),
          t("Caducado", "Expired"),
        ],
      ],
      [
        t("Momento", "Stage"),
        [
          t("Sin interrupción", "No interruption"),
          t("Tras la caída", "After crash"),
          t("Tras recuperar", "After recovery"),
        ],
      ],
    ],
    (retry, state, phase) => {
      const charges = retry === 0 ? 2 : 1;
      show(
        [
          [t("Cargos", "Charges"), charges, 2],
          [
            t("Preparaciones distintas", "Distinct packing requests"),
            state ? 0 : 1,
            2,
          ],
        ],
        (state
          ? t(
              "En revisión. No se prepara.",
              "Under review. Packing is on hold.",
            )
          : phase === 1
            ? t(
                "Sigue listo. Al recuperar se reutiliza la clave.",
                "Still ready. Recovery reuses the key.",
              )
            : phase === 2
              ? t(
                  "Enviado tras repetir la instrucción.",
                  "Sent after retrying.",
                )
              : t("Enviado.", "Sent.")) +
          (charges > 1
            ? t(
                " Consultar sólo P:1 oculta el otro cargo.",
                " Checking only P:1 misses the other charge.",
              )
            : t(
                " Hay un cargo en el proveedor.",
                " The provider recorded one charge.",
              )),
      );
    },
  ],
  [
    t("¿Dónde se perdió el acarreo?", "Where did the carry go?"),
    [
      [t("Disponibles", "Available"), [0, 255, 0]],
      [t("Solicitud", "Requested"), [0, 255, 1]],
    ],
    (s, q) => {
      const left = (s - q + 256) % 256;
      show(
        [
          [t("Suma en 8 bits", "8-bit sum"), (left + q) % 256, 510],
          [t("Suma en 9 bits", "9-bit sum"), left + q, 510],
        ],
        t("La resta en ocho bits deja ", "The 8-bit subtraction leaves ") +
          left +
          ". " +
          (q > s
            ? t(
                "Se ha reservado más de lo disponible. La suma modular lo oculta.",
                "The order exceeds stock. Modular addition hides it.",
              )
            : q === 0
              ? t(
                  "Las sumas coinciden, pero no aceptamos cantidades nulas.",
                  "The sums match, but zero is invalid.",
                )
              : t(
                  "Cantidad válida. Ambas sumas recuperan el valor inicial.",
                  "Valid amount. Both sums recover the initial stock.",
                )),
      );
    },
  ],
  [
    t("¿Qué habría que revisar?", "What needs a fresh check?"),
    [
      [
        t("Cambio", "Change"),
        [
          t("Versión de SQLite", "SQLite version"),
          t("Fórmula de Z3", "Z3 formula"),
          t("Política de reservas", "Reservation policy"),
          t("Casos del adaptador", "Adapter cases"),
          t("Mapa incompleto", "Incomplete map"),
          t("Sólo documentación", "Documentation only"),
        ],
      ],
    ],
    (change) => {
      const result = (stale) =>
        stale
          ? t("Volver a comprobar", "Run again")
          : t("Reutilizable", "Reusable");
      show(
        [
          [t("Modelo", "Model"), result([1, 2, 4].includes(change))],
          [t("Adaptador", "Adapter"), result([0, 2, 3, 4].includes(change))],
        ],
        change === 4
          ? t(
              "Repite el conjunto completo mientras falten dependencias.",
              "Run the full suite until the missing dependencies are known.",
            )
          : t(
              "Suponemos que todo lo demás sigue igual. Seleccionar una comprobación no implica que haya pasado.",
              "All other inputs stay the same. Selecting a check does not tell us whether it passed.",
            ),
      );
    },
  ],
  [
    t("Dos formas de redondear", "Two ways to round"),
    [
      [t("Precio en céntimos", "Price in cents"), [1, 25, 3]],
      [t("Descuento (%)", "Discount (%)"), [0, 100, 50, 5]],
    ],
    (c, p) => {
      const x = c - Math.floor((c * p + 50) / 100),
        y = Math.floor((c * (100 - p) + 50) / 100);
      show(
        [
          [t("Redondear el descuento", "Round the discount"), x, c],
          [t("Redondear el total", "Round the total"), y, c],
        ],
        x === y
          ? t(
              "El recibo no distingue las reglas. Prueba con tres céntimos al 50 %.",
              "Both rules agree. Try three cents at 50%.",
            )
          : t(
              "El cliente paga un céntimo más en la segunda variante. La tienda eligió la primera.",
              "The second rule costs the customer an extra cent. The store chose the first.",
            ),
      );
    },
  ],
  [
    t("Coste del piloto ficticio", "Cost of a fictional pilot"),
    [
      [
        t(
          "Minutos ahorrados al detectar el fallo",
          "Minutes saved by catching the bug",
        ),
        [0, 90, 25],
      ],
      [
        t("Minutos por el falso bloqueo", "Minutes lost to a false block"),
        [0, 60, 10],
      ],
    ],
    (benefit, cost) => {
      const balance = benefit - 17 - cost;
      show(
        [
          [t("Trabajo evitado (min)", "Work avoided (min)"), benefit, 90],
          [
            t("Revisión extra y bloqueo (min)", "Extra review and delay (min)"),
            17 + cost,
            90,
          ],
        ],
        t("Supuesto ficticio. ", "Fictional example. ") +
          (balance < 0
            ? t("Se dedican ", "This costs ") +
              -balance +
              t(" minutos adicionales.", " extra minutes.")
            : t("Se ahorran ", "This saves ") +
              balance +
              t(" minutos.", " minutes.")) +
          t(
            " El impacto para el cliente queda fuera de esta cuenta.",
            " Customer impact is outside this calculation.",
          ),
      );
    },
  ],
];

const chosen = Number(new URLSearchParams(location.search).get("lab"));
const index =
  Number.isInteger(chosen) && chosen > 0 && chosen <= labs.length ? chosen : 1;
const [title, fields, render] = labs[index - 1];
document.querySelector("#intro").textContent +=
  " · " + String(index).padStart(2, "0");
document.querySelector("h1").textContent = document.title = title;
const readers = fields.map((args) => control(...args));
const update = () => render(...readers.map((read) => read()));
root.addEventListener("input", update);
update();
