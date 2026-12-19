// Relative Motion Lab · compare.js
// Same-or-different comparison table and inertial / accelerating / rotating frame message.
import { t } from "../../kit/kit.js";
import { $ } from "./dom.js";
import { sub, len } from "./vec.js";
import { st, U, kin, rotating, frameInertial, dispUnit } from "./state.js";
import { ext } from "./layout.js";
import { f2, fv } from "./panels.js";

export function updateTable() {
  const k = kin(st.t),
    k0 = kin(0),
    hid = st.pred.on ? st.pred.panel : null,
    eqv = (a, b, sc) => len(sub(a, b)) <= 1e-6 * Math.max(1, sc);
  const sc = Math.max(1, len(k.S.r), len(k.P.r)),
    q = "?",
    uL = dispUnit(st.units[0]),
    uT = dispUnit(st.units[1]);
  const rows = [
    [`t <small>${uT}</small>`, f2(st.t), f2(st.t), true],
    [`${t("cmp.pos")} <small>${uL}</small>`, fv(k.S.r), fv(k.P.r), eqv(k.S.r, k.P.r, sc)],
    [
      `${t("cmp.disp")} <small>${t("cmp.since0", { u: uL })}</small>`,
      fv(sub(k.S.r, k0.S.r)),
      fv(sub(k.P.r, k0.P.r)),
      eqv(sub(k.S.r, k0.S.r), sub(k.P.r, k0.P.r), sc),
    ],
    [`${t("cmp.vel")} <small>${U("V")}</small>`, fv(k.S.v), fv(k.P.v), eqv(k.S.v, k.P.v, ext.mv || 1)],
    [
      `${t("cmp.speed")} <small>${U("V")}</small>`,
      f2(len(k.S.v)),
      f2(len(k.P.v)),
      Math.abs(len(k.S.v) - len(k.P.v)) <= 1e-6 * Math.max(1, ext.mv || 1),
    ],
    [`${t("cmp.acc")} <small>${U("A")}</small>`, fv(k.S.a), fv(k.P.a), eqv(k.S.a, k.P.a, ext.ma || 1)],
  ];
  $("#tbody").innerHTML = rows
    .map((r, i) => {
      const sv = hid === "S" && i ? q : r[1],
        pv = hid === "P" && i ? q : r[2],
        vd =
          hid && i
            ? ""
            : `<span class="${r[3] ? "v-same" : "v-diff"}">${r[3] ? t("cmp.same") : t("cmp.diff")}</span>`;
      return `<tr><td>${r[0]}</td><td>${sv}</td><td>${pv}</td><td>${vd}</td></tr>`;
    })
    .join("");
}

export function updateFrameMsg() {
  $("#frameMsg").innerHTML = rotating()
    ? t("cmp.msgRot")
    : frameInertial()
      ? t("cmp.msgInertial")
      : t("cmp.msgAccel");
}
