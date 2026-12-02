import React, { useEffect, useMemo, useState } from "react";
import { LEVELS, fmt, fmtDate, fmtShort, relDays, num } from "../lib/calc.js";
import { evaluate } from "../lib/templates.js";
import { diagnoseItem } from "../lib/ai.js";
import { Icon, Pill, Sheet, Tabs, useToast, Header, LineChart, Empty, CountUp, FilterBar, applyFilter, ShowMore, Chispa, PhotoViewer } from "../ui.jsx";
import { EqRow } from "./Home.jsx";
import { sortByRisk } from "../lib/analysis.js";

const PH = { L1: "#F5C518", L2: "#6FA0FF", L3: "#FF6B5A", MAX: "var(--text)" };

function ChartCard({ title, sub, children, delay = 0 }) {
  return (
    <section className="card in chartc" style={{ animationDelay: delay + "ms" }}>
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 6 }}>
        <h2 className="h2">{title}</h2>{sub}
      </div>
      {children}
    </section>
  );
}
const Legend = ({ items }) => (
  <div className="row" style={{ gap: 12, flexWrap: "wrap", fontSize: 11, color: "var(--muted)", marginTop: 4 }}>
    {items.map((i) => <span key={i.n} className="row" style={{ gap: 5 }}><span style={{ width: 10, height: 3, borderRadius: 2, background: i.c }} />{i.n}</span>)}
  </div>
);

const photoLabel = (id, k, store) => (/^t:/.test(id) ? "Termografía" : /^e:/.test(id) ? "Equipo" : (store.photoLabels || [])[k] || "Foto " + (k + 1));
function Photo({ id, store, onOpen, label }) {
  const [url, setUrl] = useState(null);
  useEffect(() => { let on = true; store.getPhoto(id).then((u) => on && setUrl(u)); return () => { on = false; }; }, [id]); // eslint-disable-line
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 3, alignItems: "center" }}>
      <button className="thumb press" style={{ width: 96, height: 96 }} onClick={() => url && onOpen()} aria-label={"Ver foto completa" + (label ? " de " + label : "")}>
        {url ? <img src={url} alt="" className="fade" /> : null}
        <span className="pf-zoom"><Icon n="expand" size={12} /></span>
      </button>
      {label && <span className="muted" style={{ fontSize: 10, fontWeight: 600 }}>{label}</span>}
    </div>
  );
}

function Detail({ ctx, r, it, onClose }) {
  const { store, isAdmin, go, th, session } = ctx;
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const [big, setBig] = useState(null);
  const ev = evaluate(it.eq.type, r.values || {}, th, it.eq.plate || {});
  const photoItems = (r.photoIds || []).map((id, k) => ({ id, label: photoLabel(id, k, store) }));
  const canEdit = isAdmin || (!ctx.readOnly && r.userId === session.uid);
  const del = async () => {
    try {
      (r.photoIds || []).forEach((p) => store.removePhoto(p));
      await store.remove("readings", r.id);
      toast("Lectura eliminada");
      onClose();
    } catch (e) { toast("No se pudo eliminar: " + (e.code === "permission-denied" ? "la base de datos no lo permite para tu usuario" : e.message), "bad"); }
  };
  return (
    <>
      <div className="row" style={{ alignItems: "flex-start" }}>
        <div className="grow">
          <div className="display" style={{ fontSize: 19, fontWeight: 600 }}>{fmtDate(r.date)}</div>
          <div className="muted" style={{ fontSize: 13 }}>{r.userName || "—"} · {it.eq.name.split(" · ")[0]}</div>
        </div>
        <Pill level={ev.worst} />
      </div>
      <div>
        {ev.rows.map((x) => (
          <div key={x.id} className="row" style={{ minHeight: 34, borderTop: "1px solid var(--s2)", fontSize: 14 }}>
            <span className="grow">{x.name}</span><span className="mono">{x.value}</span>
            <span style={{ width: 8, height: 8, borderRadius: 4, background: LEVELS[x.level].color }} />
          </div>
        ))}
      </div>
      {it.T.sections.map((s) => {
        const fields = s.groups.flatMap((g) => g.fields).filter((f) => r.values && r.values[f.k] !== undefined && r.values[f.k] !== "");
        if (!fields.length) return null;
        return (
          <div key={s.id}>
            <div className="row" style={{ gap: 6, fontSize: 12, fontWeight: 700, color: s.color, marginBottom: 6 }}><Icon d={s.icon} size={14} />{s.title.toUpperCase()}</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(88px,1fr))", gap: 6 }}>
              {fields.map((f) => (
                <div key={f.k} className="card" style={{ background: "var(--s2)", padding: "7px 10px" }}>
                  <div className="muted ellipsis" style={{ fontSize: 11 }}>{f.name || f.tag}</div>
                  <div className="mono" style={{ fontWeight: 600, fontSize: 15 }}>{num(r.values[f.k]) !== null && f.kind !== "choice" ? String(r.values[f.k]).replace(".", ",") : r.values[f.k]} <span className="muted" style={{ fontSize: 11 }}>{f.unit}</span></div>
                </div>
              ))}
            </div>
          </div>
        );
      })}
      {r.notes && <div className="card" style={{ background: "var(--s2)", fontSize: 14 }}><span className="muted" style={{ fontSize: 11, display: "block" }}>NOTAS</span>{r.notes}</div>}
      {(r.photoIds || []).length > 0 && (
        <div>
          <div className="muted" style={{ fontSize: 11, marginBottom: 6 }}>FOTOS · toca para verlas completas y descargarlas</div>
          <div className="row" style={{ gap: 10, overflowX: "auto", alignItems: "flex-start" }}>{photoItems.map((p, k) => <Photo key={p.id} id={p.id} label={p.label} store={store} onOpen={() => setBig(k)} />)}</div>
        </div>
      )}
      {big !== null && <PhotoViewer items={photoItems} start={big} store={store} name={it.eq.name.split(" · ")[0]} date={r.date} onClose={() => setBig(null)} />}
      {canEdit && (
        <div className="row" style={{ gap: 8 }}>
          <button className="btn sec press" style={{ flex: 1, height: 44 }} onClick={() => go("read", { editId: r.id })}><Icon n="edit" size={17} /> Editar</button>
          {isAdmin && (!confirm
            ? <button className="btn ghost press" style={{ flex: 1, height: 44, color: "var(--on-bad)" }} onClick={() => setConfirm(true)}><Icon n="trash" size={17} /> Eliminar</button>
            : <button className="btn danger press fade" style={{ flex: 1, height: 44 }} onClick={del}>Confirmar</button>)}
        </div>
      )}
    </>
  );
}

function EquipmentHistory({ ctx, it }) {
  const { go, th, data } = ctx;
  const [tab, setTabRaw] = useState("trend");
  const [dir, setDir] = useState(0);
  const ORDER = ["trend", "rec", "diag"];
  const setTab = (t) => { if (t === tab) return; setDir(ORDER.indexOf(t) > ORDER.indexOf(tab) ? 1 : -1); setTabRaw(t); };
  const touch = React.useRef(null);
  const onTouchStart = (e) => { const t = e.touches[0]; touch.current = { x: t.clientX, y: t.clientY }; };
  const onTouchEnd = (e) => {
    if (!touch.current) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touch.current.x, dy = t.clientY - touch.current.y;
    touch.current = null;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const i = ORDER.indexOf(tab) + (dx < 0 ? 1 : -1);
    if (ORDER[i]) setTab(ORDER[i]);
  };
  const [sel, setSel] = useState(null);
  const rs = it.readings;
  // Administrador: seleccionar varias lecturas y borrarlas de una vez
  const toast = useToast();
  const [pick, setPick] = useState(null); // null = modo normal; Set = ids elegidos
  const [sure, setSure] = useState(false);
  const togglePick = (id) => { const n = new Set(pick); n.has(id) ? n.delete(id) : n.add(id); setPick(n); setSure(false); };
  const delPicked = async () => {
    const ids = [...pick];
    try {
      rs.filter((r) => pick.has(r.id)).forEach((r) => (r.photoIds || []).forEach((p) => ctx.store.removePhoto(p)));
      if (ctx.store.removeMany) await ctx.store.removeMany("readings", ids);
      else for (const id of ids) await ctx.store.remove("readings", id);
      toast(`${ids.length} ${ids.length === 1 ? "lectura eliminada" : "lecturas eliminadas"}`);
      setPick(null); setSure(false);
    } catch (e) { toast("No se pudo eliminar: " + (e.code === "permission-denied" ? "la base de datos no lo permite para tu usuario" : e.message), "bad"); }
  };
  const labels = rs.map((r) => fmtShort(r.date));
  const V = (k) => rs.map((r) => num(r.values && r.values[k]));
  const E = it.T.evalKeys;
  const diag = diagnoseItem(it, th);
  const ccm = data.ccms.find((c) => c.id === it.eq.ccmId);
  const maxT = Math.max(...rs.map((r) => num(r.values && r.values.tMax) ?? -Infinity));
  const selR = sel && rs.find((r) => r.id === sel);

  return (
    <main className="screen">
      <Header eyebrow={`${it.T.label}${ccm ? " · " + ccm.name : ""}`} title={it.eq.name.split(" · ")[0]} onBack={() => go("hist")}
        right={<button className="icon-btn light press" onClick={() => go("read", { eqId: it.eq.id })} aria-label="Nueva lectura"><Icon n="plus" /></button>} />
      <div className="row in" style={{ gap: 8, marginTop: -4 }}>
        <Pill level={it.level} />
        <span className="muted" style={{ fontSize: 13 }}>{it.eq.name.split(" · ").slice(1).join(" · ")}</span>
      </div>
      <Tabs value={tab} onChange={setTab} items={[{ id: "trend", label: "Tendencias" }, { id: "rec", label: "Registros", count: rs.length }, { id: "diag", label: "Diagnóstico", count: diag.length || undefined }]} />

      {!rs.length && <Empty icon="chart" title="Sin lecturas" text="Registra la primera para ver tendencias." action={<button className="btn sec press" style={{ height: 42 }} onClick={() => go("read", { eqId: it.eq.id })}>Nueva lectura</button>} />}

      <div key={tab} className={"tabpanel" + (dir > 0 ? " from-r" : dir < 0 ? " from-l" : "")} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      {tab === "trend" && rs.length > 0 && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
            {[
              { l: "ΔT actual", v: it.ev && it.ev.dT ? fmt(it.ev.dT.value) + "°" : "—" },
              { l: "Máx. histórico", v: Number.isFinite(maxT) ? fmt(maxT) + "°" : "—" },
              { l: "Tendencia ΔT", v: it.dtTrend !== null ? (it.dtTrend > 0 ? "+" : "") + fmt(it.dtTrend) + "/m" : "—", c: it.dtTrend > 0.5 ? "var(--warn)" : undefined }
            ].map((k, i) => (
              <div key={k.l} className="card in kpi" style={{ padding: "10px 12px", animationDelay: i * 60 + "ms" }}>
                <div className="mono" style={{ fontSize: 18, fontWeight: 600, color: k.c }}><CountUp text={k.v} delay={80 + i * 60} /></div>
                <div className="muted" style={{ fontSize: 11 }}>{k.l}</div>
              </div>
            ))}
          </div>
          {it.monthsToMajor !== null && it.monthsToMajor < 12 && (
            <div className="card in sheen" style={{ background: "var(--tint-warn)", fontSize: 14, animationDelay: "180ms" }}>
              <b style={{ color: "var(--warn)" }}>Proyección:</b> a este ritmo el ΔT llega a {th.deltaTMayor} °C (deficiencia mayor) en ~{Math.max(1, Math.round(it.monthsToMajor))} {Math.round(it.monthsToMajor) === 1 ? "mes" : "meses"}.
            </div>
          )}
          {(it.rank >= 1 || diag.length > 0 || (it.dtTrend !== null && it.dtTrend > 0.3)) && (
            <div className="card in sayer" style={{ animationDelay: "200ms" }}>
              <Chispa size={46} mood={it.rank >= 3 ? "alert" : it.rank >= 2 ? "worry" : "ok"} label="Chispa" sleepAfter={90000} roam={4} turn={24} float={3} />
              <div style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 0 }}>
                <span style={{ fontSize: 14, lineHeight: 1.45 }}>
                  {diag[0] ? <><b>{diag[0].title}.</b> {diag[0].detail}</> : <b>{LEVELS[it.level].label}.</b>}
                  {it.dtTrend !== null && it.dtTrend > 0.3 ? ` El ΔT sube ${fmt(it.dtTrend)} °C por mes.` : ""}
                </span>
                <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                  <button className="btn sec press" style={{ height: 40, fontSize: 13, padding: "0 14px" }} onClick={() => go("ai", { eqId: it.eq.id })}>Preguntarle a Chispa</button>
                </div>
              </div>
            </div>
          )}
          <ChartCard title="ΔT ENTRE FASES · °C" delay={220}>
            <LineChart delay={220} labels={labels} series={[{ name: "ΔT", color: "var(--peach)", area: true, values: it.series.map((s) => s.dT) }]}
              bands={[{ y: th.deltaTMedia, color: "#FFB05C", label: "probable" }, { y: th.deltaTMayor, color: "#FF7A59", label: "mayor" }]} />
          </ChartCard>
          <ChartCard title="TEMPERATURA POR FASE · °C" delay={360}>
            <LineChart delay={360} labels={labels} series={[{ name: "L1", color: PH.L1, values: V("tL1") }, { name: "L2", color: PH.L2, values: V("tL2") }, { name: "L3", color: PH.L3, values: V("tL3") }, { name: "Máx", color: PH.MAX, values: V("tMax") }]} />
            <Legend items={[{ n: "L1", c: PH.L1 }, { n: "L2", c: PH.L2 }, { n: "L3", c: PH.L3 }, { n: "Máx", c: PH.MAX }]} />
          </ChartCard>
          {E.current && (
            <ChartCard title="CORRIENTE POR FASE · A" delay={500}>
              <LineChart delay={500} labels={labels} series={E.current.map((k, i) => ({ name: "L" + (i + 1), color: [PH.L1, PH.L2, PH.L3][i], values: V(k) }))}
                bands={num((it.eq.plate || {}).in) ? [{ y: num(it.eq.plate.in), color: "#8B8B93", label: "nominal" }] : null} />
              <Legend items={[{ n: "L1", c: PH.L1 }, { n: "L2", c: PH.L2 }, { n: "L3", c: PH.L3 }]} />
            </ChartCard>
          )}
          {E.voltage && E.voltage.some((k) => V(k).some((x) => x !== null)) && (() => {
            // Tensión por fase, con la nominal de placa si existe; avisa si alguna lectura sale de ±10 % (EN 50160)
            const vn = num((it.eq.plate || {}).vn);
            const last = E.voltage.map((k) => { const v = V(k).filter((x) => x !== null); return v.length ? v[v.length - 1] : null; });
            const all = E.voltage.flatMap((k) => V(k)).filter((x) => x !== null);
            const out = vn ? all.filter((x) => Math.abs(x - vn) / vn > 0.1).length : 0;
            return (
              <ChartCard title="TENSIÓN POR FASE · V" delay={540}>
                <LineChart delay={540} labels={labels} series={E.voltage.map((k, i) => ({ name: "L" + (i + 1), color: [PH.L1, PH.L2, PH.L3][i], values: V(k) }))}
                  bands={vn ? [{ y: vn, color: "#8B8B93", label: "nominal" }] : null} />
                <Legend items={[{ n: "L1", c: PH.L1 }, { n: "L2", c: PH.L2 }, { n: "L3", c: PH.L3 }]} />
                <p className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                  Última: {last.map((v, i) => "L" + (i + 1) + " " + (v === null ? "—" : fmt(v, 0))).join(" · ")} V
                  {vn ? (out ? ` · ${out} ${out === 1 ? "lectura" : "lecturas"} fuera de ±10 % de ${fmt(vn, 0)} V` : ` · dentro de ±10 % de ${fmt(vn, 0)} V`) : ""}
                </p>
              </ChartCard>
            );
          })()}
          {(() => {
            const AUX = [{ k: "tBreaker", n: "Breaker", c: "#C08BFF" }, { k: "tContactor", n: "Contactor", c: "#3FD0B6" }, { k: "tBar", n: "Barras", c: "#FFB05C" }].filter((a) => V(a.k).some((x) => x !== null));
            if (!AUX.length) return null;
            const ref = V("tMax");
            return (
              <ChartCard title="BREAKER Y CONTACTOR · °C" delay={580} sub={<span className="muted" style={{ fontSize: 11 }}>solo referencia</span>}>
                <LineChart delay={580} labels={labels} series={[...AUX.map((a) => ({ name: a.n, color: a.c, values: V(a.k) })), ...(ref.some((x) => x !== null) ? [{ name: "Máx bornes", color: "var(--muted)", values: ref }] : [])]} />
                <Legend items={[...AUX.map((a) => ({ n: a.n, c: a.c })), ...(ref.some((x) => x !== null) ? [{ n: "Máx bornes", c: "var(--muted)" }] : [])]} />
                {AUX.map((a) => { const v = V(a.k).filter((x) => x !== null); if (v.length < 2) return null; const d = v[v.length - 1] - v[0]; return <p key={a.k} className="muted" style={{ fontSize: 12, marginTop: 4 }}>{a.n}: {fmt(v[0])} → {fmt(v[v.length - 1])} °C ({d >= 0 ? "+" : ""}{fmt(d)} °C){d > 10 ? " · subida importante, revisar conexiones y ajuste" : ""}</p>; })}
              </ChartCard>
            );
          })()}
          <ChartCard title="DESBALANCE · %" delay={640}>
            <LineChart delay={640} labels={labels} series={[{ name: "Corriente", color: "var(--lilac)", values: it.series.map((s) => s.dI) }, ...(E.voltage ? [{ name: "Tensión", color: "var(--sky)", values: it.series.map((s) => s.dV) }] : [])]} />
            <Legend items={[{ n: "Corriente", c: "var(--lilac)" }, ...(E.voltage ? [{ n: "Tensión", c: "var(--sky)" }] : [])]} />
          </ChartCard>
        </>
      )}

      {tab === "rec" && (
        <div>
          {ctx.isAdmin && rs.length > 0 && (
            <div className="row" style={{ justifyContent: "space-between", marginBottom: 8 }}>
              <span className="muted" style={{ fontSize: 12 }}>{pick ? `${pick.size} de ${rs.length} elegidas` : `${rs.length} ${rs.length === 1 ? "lectura" : "lecturas"}`}</span>
              <div className="row" style={{ gap: 6 }}>
                {pick && <button className="chip press" onClick={() => { setPick(pick.size === rs.length ? new Set() : new Set(rs.map((r) => r.id))); setSure(false); }}>{pick.size === rs.length ? "Ninguna" : "Todas"}</button>}
                <button className="chip press" onClick={() => { setPick(pick ? null : new Set()); setSure(false); }}>{pick ? "Cancelar" : "Seleccionar para borrar"}</button>
              </div>
            </div>
          )}
          {rs.slice().reverse().map((r, k) => {
            const ev = evaluate(it.eq.type, r.values || {}, th, it.eq.plate || {});
            const on = pick && pick.has(r.id);
            return (
              <button key={r.id} className="hotrow in" aria-pressed={pick ? !!on : undefined} style={{ gridTemplateColumns: pick ? "26px minmax(0,1fr) auto auto" : "minmax(0,1fr) auto auto", animationDelay: 60 + Math.min(k, 10) * 40 + "ms", boxShadow: on ? "inset 0 0 0 1.5px var(--on-bad)" : undefined }} onClick={() => (pick ? togglePick(r.id) : setSel(r.id))}>
                {pick && <span style={{ width: 22, height: 22, borderRadius: 11, display: "grid", placeItems: "center", background: on ? "var(--crit)" : "transparent", boxShadow: on ? "none" : "inset 0 0 0 1.5px var(--muted)", color: "#fff" }}>{on && <Icon n="check" size={14} w={3} />}</span>}
                <span className="sev" style={{ width: 3, background: LEVELS[ev.worst].color }} />
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: "block", fontWeight: 700, fontSize: 14 }}>{fmtDate(r.date)}</span>
                  <span className="muted ellipsis" style={{ display: "block", fontSize: 12 }}>{r.userName}{r.notes ? " · " + r.notes : ""}</span>
                </span>
                <span className="row" style={{ gap: 4, color: "var(--muted)" }}>{(r.photoIds || []).length > 0 && <Icon n="image" size={15} />}</span>
                <span className="mono" style={{ fontWeight: 600 }}>{ev.dT ? fmt(ev.dT.value) + "°" : "—"}</span>
              </button>
            );
          })}
          {pick && pick.size > 0 && (
            <div className="card fade" style={{ position: "sticky", bottom: 92, zIndex: 5, background: "color-mix(in srgb, var(--crit) 20%, var(--bg))", boxShadow: "0 14px 34px -10px rgba(0,0,0,.6), inset 0 0 0 1px color-mix(in srgb, var(--crit) 45%, transparent)", display: "flex", flexDirection: "column", gap: 10, marginTop: 4 }}>
              {sure && <span style={{ fontSize: 14 }}>Se borran <b>{pick.size} {pick.size === 1 ? "lectura" : "lecturas"}</b> de {it.eq.name.split(" · ")[0]}, también en la app inicial. No se puede deshacer.</span>}
              {!sure
                ? <button className="btn danger press" style={{ height: 46 }} onClick={() => setSure(true)}><Icon n="trash" size={17} /> Eliminar {pick.size} {pick.size === 1 ? "lectura" : "lecturas"}</button>
                : <div className="row" style={{ gap: 8 }}><button className="btn sec press" style={{ flex: 1, height: 44 }} onClick={() => setSure(false)}>No</button><button className="btn danger press" style={{ flex: 1, height: 44 }} onClick={delPicked}>Sí, eliminar</button></div>}
            </div>
          )}
        </div>
      )}

      {tab === "diag" && (
        <>
          {!diag.length && rs.length > 0 && <Empty icon="check" title="Sin hallazgos" text="La última lectura está dentro de los umbrales." />}
          {diag.map((d, k) => (
            <section key={d.id} className="card in" style={{ animationDelay: 60 + k * 80 + "ms", display: "flex", flexDirection: "column", gap: 8 }}>
              <div className="row" style={{ justifyContent: "space-between" }}><b>{d.title}</b><Pill level={d.level} /></div>
              <p style={{ fontSize: 14 }}>{d.detail}</p>
              {d.causes.length > 0 && <div><div className="h2" style={{ marginBottom: 4 }}>CAUSAS PROBABLES</div><ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, color: "var(--muted)" }}>{d.causes.map((c) => <li key={c}>{c}</li>)}</ul></div>}
              {d.rec.length > 0 && <div><div className="h2" style={{ marginBottom: 4 }}>QUÉ HACER</div><ul style={{ margin: 0, paddingLeft: 18, fontSize: 14 }}>{d.rec.map((c) => <li key={c}>{c}</li>)}</ul></div>}
            </section>
          ))}
          {(ctx.data.pq || []).filter((p) => p.equipmentId === it.eq.id).length > 0 && (
            <section className="card in" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <b>Calidad de energía · Fluke 435</b>
              {(ctx.data.pq || []).filter((p) => p.equipmentId === it.eq.id).sort((a, b) => String(b.date).localeCompare(String(a.date))).map((p) => (
                <button key={p.id} className="okrow" onClick={() => go("pq", { pqId: p.id })}>
                  <Icon n="spark" size={16} style={{ color: "var(--lilac)" }} />
                  <span className="grow" style={{ fontSize: 14 }}>{fmtDate(p.date)} · {(p.images || []).length} pantallas</span>
                  <Icon n="chev" size={15} style={{ color: "var(--muted)" }} />
                </button>
              ))}
            </section>
          )}
          <button className="btn sec press" onClick={() => go("pq", { eqId: it.eq.id })}><Icon n="file" size={18} /> Agregar medición del analizador</button>
          <button className="btn sec press" onClick={() => go("ai", { eqId: it.eq.id })} style={{ background: "var(--tint-ai)", color: "var(--lilac)" }}><Icon n="spark" size={18} /> Preguntar al asistente</button>
        </>
      )}
      </div>

      <Sheet open={!!selR} onClose={() => setSel(null)} label="Detalle de la lectura">
        {selR && <Detail ctx={ctx} r={selR} it={it} onClose={() => setSel(null)} />}
      </Sheet>
    </main>
  );
}

export default function History({ ctx }) {
  const { route, items, data, go, th } = ctx;
  const it = route.eqId && items.find((i) => i.eq.id === route.eqId);
  const [limit, setLimit] = useState(40);
  const sorted = useMemo(() => sortByRisk(applyFilter(items, ctx.filter, ctx.data)), [items, ctx.filter]);
  if (it) return <EquipmentHistory ctx={ctx} it={it} />;
  const ids = new Set(sorted.map((i) => i.eq.id));
  const recent = data.readings.filter((r) => ids.has(r.equipmentId)).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 12);
  const eqMap = Object.fromEntries(items.map((i) => [i.eq.id, i]));
  return (
    <main className="screen">
      <Header eyebrow={`${data.readings.length} lecturas`} title="Histórico" />
      {!data.readings.length && <Empty icon="chart" title="Aún no hay lecturas" />}
      <FilterBar ctx={ctx} count={sorted.length} />
      {items.length > 0 && !sorted.length && <Empty icon="search" title="Sin resultados" text="Cambia la planta, el CCM o la búsqueda." />}
      {sorted.length > 0 && <h2 className="h2 in" style={{ margin: "4px 2px 0" }}>POR EQUIPO · PRIMERO LOS QUE REQUIEREN ATENCIÓN</h2>}
      <div>{sorted.slice(0, limit).map((i) => <EqRow key={i.eq.id} it={i} ctx={ctx} th={th} onClick={() => go("hist", { eqId: i.eq.id })} />)}</div>
      <ShowMore total={sorted.length} shown={Math.min(limit, sorted.length)} onMore={() => setLimit(limit + 60)} />
      {recent.length > 0 && <h2 className="h2 in" style={{ margin: "8px 2px 0" }}>ÚLTIMAS LECTURAS</h2>}
      <div>
        {recent.map((r) => {
          const e = eqMap[r.equipmentId];
          if (!e) return null;
          const ev = evaluate(e.eq.type, r.values || {}, th, e.eq.plate || {});
          return (
            <button key={r.id} className="okrow" onClick={() => go("hist", { eqId: e.eq.id })}>
              <span style={{ width: 8, height: 8, borderRadius: 4, background: LEVELS[ev.worst].color }} />
              <span className="grow ellipsis" style={{ fontSize: 14 }}>{e.eq.name.split(" · ")[0]} <span className="muted">· {r.userName}</span></span>
              <span className="muted" style={{ fontSize: 12 }}>{relDays(r.date)}</span>
            </button>
          );
        })}
      </div>
    </main>
  );
}
