import { useEffect, useMemo, useState } from 'react';
import type { Hall, ZoneInfo } from '../data/hall.ts';
import type { ZoneGroup } from '../data/types.ts';
import { skipIntro } from '../scene/look.ts';
import { actions, useAppState } from '../state/store.ts';
import { freeSeats, lei, priceRange, seatNotes, seatView } from './format.ts';
import { ArchMark, ArrowLeft, CartIcon, CloseIcon, DragIcon, EyeIcon, ListIcon, TrashIcon } from './icons.tsx';
import './ui.css';

/**
 * The Romanian DOM overlay above the canvas. The root lets taps and drags
 * through to the 3D scene; only panels and buttons take them.
 */
export function Overlay({ hall }: { hall: Hall }) {
  const intro = useAppState((s) => s.introPlaying);
  const view = useAppState((s) => s.view);
  return (
    <div className={`ui ui--${view}${intro ? ' is-intro' : ''}`}>
      <Header hall={hall} />
      {view === 'overview' && <OverviewBar hall={hall} />}
      <ZonePanel hall={hall} />
      <SeatCard hall={hall} />
      <ZoneList hall={hall} />
      <CartSheet hall={hall} />
      <HoverCard hall={hall} />
      <Toast />
      <IntroHint />
      <Loader />
      <p className="ui-disclaimer">{hall.data.meta.disclaimer.replace(/\.$/, '')}</p>
    </div>
  );
}

function Header({ hall }: { hall: Hall }) {
  const cartCount = useAppState((s) => s.cart.length);
  const view = useAppState((s) => s.view);
  return (
    <header className="ui-header">
      <div className="ui-brand">
        <ArchMark size={30} className="ui-brand__mark" />
        <div className="ui-brand__text">
          <span className="ui-brand__venue">Teatrul Național Cluj-Napoca · Opera Națională Română</span>
          <h1 className="ui-brand__title">
            {hall.data.meta.hall} <span className="ui-brand__sub">· Vezi locul tău</span>
          </h1>
        </div>
        <span className="ui-badge" title={hall.data.meta.availabilityNote}>
          DEMO
        </span>
      </div>
      <div className="ui-header__actions">
        {view !== 'overview' && (
          <button type="button" className="ui-iconbtn" onClick={() => actions.goToOverview()} aria-label="Înapoi la sală">
            <ArrowLeft />
            <span className="ui-iconbtn__label">Sala</span>
          </button>
        )}
        <button type="button" className="ui-iconbtn" onClick={() => actions.openZoneList(true)} aria-label="Alege zona din listă">
          <ListIcon />
          <span className="ui-iconbtn__label">Zone</span>
        </button>
        <button type="button" className="ui-iconbtn ui-iconbtn--cart" onClick={() => actions.openCart(true)} aria-label={`Coș (${cartCount})`}>
          <CartIcon />
          {cartCount > 0 && <span className="ui-count">{cartCount}</span>}
        </button>
      </div>
    </header>
  );
}

/** Overview: price legend and the hint (bottom). */
function OverviewBar({ hall }: { hall: Hall }) {
  const inTransit = useAppState((s) => s.inTransit);
  const total = hall.seats.length;
  const free = useMemo(() => hall.zones.reduce((a, z) => a + z.free, 0), [hall]);
  return (
    <section className={`ui-bottom${inTransit ? ' is-hidden' : ''}`} aria-label="Legenda prețurilor">
      <p className="ui-hint">
        Atinge o zonă din sală sau{' '}
        <button type="button" className="ui-link" onClick={() => actions.openZoneList(true)}>
          alege din listă
        </button>
        . <span className="ui-hint__muted">{freeSeats(free)} din {total}.</span>
      </p>
      <ul className="ui-legend">
        {hall.data.categories.map((c) => (
          <li key={c.id} className="ui-legend__item" title={c.description}>
            <span className="ui-dot" style={{ background: c.color }} aria-hidden />
            <span className="ui-legend__name">Cat. {c.id}</span>
            <strong>{c.backPrice ? `${c.price}/${c.backPrice}` : c.price} lei</strong>
          </li>
        ))}
        <li className="ui-legend__item">
          <span className="ui-dot ui-dot--grey" aria-hidden />
          <span className="ui-legend__name">Indisponibil</span>
        </li>
      </ul>
    </section>
  );
}

const GROUPS: { id: ZoneGroup; title: string }[] = [
  { id: 'parter', title: 'Parter' },
  { id: 'rang1', title: 'Loje · Rang I' },
  { id: 'rang2', title: 'Loje · Rang II' },
  { id: 'balcon', title: 'Balcon și galerii' },
];

function ZoneDots({ hall, zone }: { hall: Hall; zone: ZoneInfo }) {
  return (
    <span className="ui-zonedots" aria-hidden>
      {zone.categories.map((id) => (
        <span key={id} className="ui-dot ui-dot--sm" style={{ background: hall.categoryById.get(id)?.color }} />
      ))}
    </span>
  );
}

function ZoneList({ hall }: { hall: Hall }) {
  const open = useAppState((s) => s.zoneListOpen);
  const selected = useAppState((s) => s.selectedZone);
  if (!open) return null;
  return (
    <div className="ui-sheet-backdrop" onClick={() => actions.openZoneList(false)}>
      <section className="ui-sheet" role="dialog" aria-label="Alege zona" onClick={(e) => e.stopPropagation()}>
        <div className="ui-sheet__head">
          <h2>Alege zona</h2>
          <button type="button" className="ui-iconbtn" onClick={() => actions.openZoneList(false)} aria-label="Închide">
            <CloseIcon />
          </button>
        </div>
        <div className="ui-sheet__body">
          {GROUPS.map((g) => {
            const isBoxes = g.id === 'rang1' || g.id === 'rang2';
            // Boxes: the central one first, then pairs "n stânga | n dreapta" (left column = Stânga, as seen facing the stage).
            const zones = hall.zones
              .filter((z) => z.group === g.id)
              .sort((a, b) =>
                isBoxes
                  ? (a.box ?? 0) - (b.box ?? 0) || (a.side === 'S' ? 0 : 1) - (b.side === 'S' ? 0 : 1)
                  : 0,
              );
            const free = zones.reduce((a, z) => a + z.free, 0);
            return (
              <div key={g.id} className="ui-group">
                <h3>
                  {g.title} <span className="ui-muted">· {freeSeats(free)}</span>
                </h3>
                <ul className="ui-zonegrid">
                  {zones.map((z) => (
                    <li key={z.id} className={z.side === 'C' && isBoxes ? 'ui-zonegrid__wide' : undefined}>
                      <button
                        type="button"
                        className={`ui-zonebtn${z.free === 0 ? ' is-full' : ''}${z.id === selected ? ' is-current' : ''}`}
                        onClick={() => actions.focusZone(z.id)}
                      >
                        <span className="ui-zonebtn__name">
                          <ZoneDots hall={hall} zone={z} />
                          {isBoxes ? (z.side === 'C' ? 'Loja centrală' : `Loja ${z.short}`) : z.short}
                        </span>
                        <span className="ui-zonebtn__meta">
                          {z.free === 0 ? 'ocupat' : `${z.free}/${z.total} · ${priceRange(z.minPrice, z.maxPrice)}`}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
          <p className="ui-note">
            Stânga/dreapta: din perspectiva spectatorului cu fața spre scenă. Lojele se numerotează de la scenă (1) spre centru (7).
          </p>
        </div>
      </section>
    </div>
  );
}

function ZonePanel({ hall }: { hall: Hall }) {
  const zoneId = useAppState((s) => (s.view === 'zone' ? s.selectedZone : null));
  const inTransit = useAppState((s) => s.inTransit);
  const zone = zoneId ? hall.zoneById.get(zoneId) : undefined;
  if (!zone) return null;
  return (
    <section className={`ui-panel ui-zonepanel${inTransit ? ' is-arriving' : ''}`} aria-label="Zona aleasă" key={zone.id}>
      <div className="ui-panel__main">
        <h2 className="ui-panel__title">
          <ZoneDots hall={hall} zone={zone} />
          {zone.name}
        </h2>
        <p className="ui-panel__line">
          {freeSeats(zone.free)} din {zone.total} · {priceRange(zone.minPrice, zone.maxPrice)}
        </p>
        <p className="ui-panel__hint">{zone.free > 0 ? 'Atinge un loc colorat pentru a vedea scena din el.' : 'Toate locurile din această zonă sunt ocupate.'}</p>
      </div>
      <div className="ui-panel__actions">
        <button type="button" className="ui-btn ui-btn--ghost" onClick={() => actions.goToOverview()}>
          <ArrowLeft />
          Toată sala
        </button>
      </div>
    </section>
  );
}

function SeatCard({ hall }: { hall: Hall }) {
  const code = useAppState((s) => (s.view === 'seat' ? s.seatCode : null));
  const inTransit = useAppState((s) => s.inTransit);
  const inCart = useAppState((s) => (code ? s.cart.some((c) => c.code === code) : false));
  const idx = code ? hall.seatByCode.get(code) : undefined;
  if (idx === undefined) return null;
  const seat = hall.seats[idx]!;
  const zone = hall.zoneById.get(seat.zone)!;
  const cat = hall.categoryById.get(seat.category);
  const v = seatView(seat);
  const notes = seatNotes(hall, seat);
  const isBox = zone.kind === 'box';
  return (
    <section className={`ui-panel ui-seatcard${inTransit ? ' is-arriving' : ''}`} aria-label="Locul ales" key={seat.code}>
      <div className="ui-panel__main">
        <p className="ui-seatcard__zone">
          <span className="ui-dot" style={{ background: cat?.color }} aria-hidden />
          {zone.name}
        </p>
        <p className="ui-seatcard__line">
          <span>
            {isBox ? 'Rând în lojă' : 'Rând'} <strong>{seat.row}</strong>
          </span>
          <span>
            Loc <strong>{seat.number}</strong>
          </span>
          <span className="ui-seatcard__price">{lei(seat.price)}</span>
        </p>
        <p className="ui-seatcard__sub">
          {cat?.name} · vedere {v.sideText} · ≈ {Math.round(v.distance)} m până la scenă
        </p>
        {notes.length > 0 && (
          <ul className="ui-seatcard__notes">
            {notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        )}
        <p className="ui-seatcard__code">
          Cod: {seat.code} <span className="ui-seatcard__drag"><DragIcon size={13} /> Trage pentru a privi în jur</span>
        </p>
      </div>
      <div className="ui-panel__actions">
        <button type="button" className="ui-btn ui-btn--gold" onClick={() => actions.addToCart(seat.code)} disabled={inCart}>
          <CartIcon />
          {inCart ? 'În coș' : 'Adaugă în coș'}
        </button>
        <button type="button" className="ui-btn ui-btn--ghost" onClick={() => actions.recenter()} aria-label="Privește scena">
          <EyeIcon />
          Scena
        </button>
        <button type="button" className="ui-btn ui-btn--ghost" onClick={() => actions.back()}>
          <ArrowLeft />
          Alt loc
        </button>
      </div>
    </section>
  );
}

function CartSheet({ hall }: { hall: Hall }) {
  const open = useAppState((s) => s.cartOpen);
  const cart = useAppState((s) => s.cart);
  if (!open) return null;
  const items = cart
    .map((c) => {
      const i = hall.seatByCode.get(c.code);
      return i === undefined ? null : hall.seats[i]!;
    })
    .filter((s) => s !== null);
  const total = items.reduce((a, s) => a + s.price, 0);
  return (
    <div className="ui-sheet-backdrop" onClick={() => actions.openCart(false)}>
      <section className="ui-sheet ui-sheet--cart" role="dialog" aria-label="Coșul" onClick={(e) => e.stopPropagation()}>
        <div className="ui-sheet__head">
          <h2>Coșul tău</h2>
          <button type="button" className="ui-iconbtn" onClick={() => actions.openCart(false)} aria-label="Închide">
            <CloseIcon />
          </button>
        </div>
        <div className="ui-sheet__body">
          {items.length === 0 ? (
            <p className="ui-muted">Coșul este gol. Alege un loc din sală.</p>
          ) : (
            <ul className="ui-cart">
              {items.map((s) => (
                <li key={s.code} className="ui-cart__item">
                  <span className="ui-dot" style={{ background: hall.categoryById.get(s.category)?.color }} aria-hidden />
                  <span className="ui-cart__text">
                    <strong>{hall.zoneById.get(s.zone)?.name}</strong>
                    <span className="ui-muted">
                      Rând {s.row} · Loc {s.number}
                    </span>
                  </span>
                  <strong>{lei(s.price)}</strong>
                  <button type="button" className="ui-iconbtn ui-iconbtn--sm" onClick={() => actions.removeFromCart(s.code)} aria-label="Scoate din coș">
                    <TrashIcon size={16} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {items.length > 0 && (
            <p className="ui-cart__total">
              Total <strong>{lei(total)}</strong>
            </p>
          )}
          <button type="button" className="ui-btn ui-btn--gold ui-btn--block" disabled>
            Finalizează comanda
          </button>
          <p className="ui-note">Demo – fără plată reală. Prețurile sunt orientative, iar disponibilitatea este simulată.</p>
        </div>
      </section>
    </div>
  );
}

/** Desktop hover: the zone (overview) or the seat (zone view) under the mouse. */
function HoverCard({ hall }: { hall: Hall }) {
  const hz = useAppState((s) => (s.view === 'overview' && !s.inTransit ? s.hoveredZone : null));
  const hs = useAppState((s) => (s.view === 'zone' && !s.inTransit ? s.hoveredSeat : null));
  const [pos, setPos] = useState({ x: -999, y: -999 });
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') setPos({ x: e.clientX, y: e.clientY });
    };
    window.addEventListener('pointermove', onMove);
    return () => window.removeEventListener('pointermove', onMove);
  }, []);
  let body: React.ReactNode = null;
  if (hz) {
    const z = hall.zoneById.get(hz);
    if (z)
      body = (
        <>
          <strong>{z.name}</strong>
          <span>
            {freeSeats(z.free)} · {priceRange(z.minPrice, z.maxPrice)}
          </span>
        </>
      );
  } else if (hs) {
    const i = hall.seatByCode.get(hs);
    if (i !== undefined) {
      const s = hall.seats[i]!;
      body = (
        <>
          <strong>
            Rând {s.row} · Loc {s.number}
          </strong>
          <span>{hall.unavailable[i] ? 'Indisponibil' : `${hall.categoryById.get(s.category)?.name} · ${lei(s.price)}`}</span>
        </>
      );
    }
  }
  if (!body) return null;
  return (
    <div className="ui-hovercard" style={{ transform: `translate(${pos.x + 16}px, ${pos.y + 14}px)` }} role="status">
      {body}
    </div>
  );
}

function Toast() {
  const toast = useAppState((s) => s.toast);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => actions.clearToast(toast.id), 2600);
    return () => clearTimeout(t);
  }, [toast]);
  if (!toast) return null;
  return (
    <div className="ui-toast" role="status" key={toast.id}>
      {toast.text}
    </div>
  );
}

function IntroHint() {
  const intro = useAppState((s) => s.introPlaying);
  const ready = useAppState((s) => s.sceneReady);
  if (!intro || !ready) return null;
  return (
    <button type="button" className="ui-intro" onClick={() => skipIntro()}>
      Cortina e sus · atinge pentru a continua
    </button>
  );
}

function Loader() {
  const ready = useAppState((s) => s.sceneReady);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => setGone(true), 700);
    return () => clearTimeout(t);
  }, [ready]);
  if (gone) return null;
  return (
    <div className={`ui-loader${ready ? ' is-done' : ''}`} aria-live="polite">
      <ArchMark size={44} />
      <p>Se pregătește sala…</p>
    </div>
  );
}
