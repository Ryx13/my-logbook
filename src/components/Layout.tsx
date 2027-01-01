import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useApp } from '../state';
import { CaptureSheet } from './CaptureSheet';
import { EntryDrawer } from './Entries';
import { Icon } from './Icon';

const nav = [
  { to: '/', label: 'Today', icon: 'today', end: true },
  { to: '/train', label: 'Train', icon: 'train' },
  { to: '/skin', label: 'Skincare', icon: 'moon' },
  { to: '/progress', label: 'Progress', icon: 'progress' },
  { to: '/stats', label: 'Stats', icon: 'stats' },
  { to: '/savings', label: 'Savings', icon: 'savings' },
  { to: '/tracker', label: 'Tracker', icon: 'tracker' },
  { to: '/calendar', label: 'Calendar', icon: 'calendar' },
];
const log = [
  { to: '/timeline', label: 'Timeline', icon: 'timeline' },
  { to: '/projects', label: 'Projects', icon: 'projects' },
  { to: '/tasks', label: 'Tasks', icon: 'tasks' },
  { to: '/review', label: 'Review', icon: 'review' },
];

// Pages reached from the phone's "More" menu (the rest are in the tab bar).
const more = [
  ...nav.filter((n) => !['/', '/train', '/progress'].includes(n.to)),
  ...log,
  { to: '/habits', label: 'Edit boxes', icon: 'edit' },
  { to: '/settings', label: 'Settings', icon: 'settings' },
];
const saveText = { saved: 'Saved', saving: 'Saving…', error: 'Not saved', memory: 'Not saving here' };

export function Layout() {
  const { capture, openCapture, toast, saveState, local, example, setExample } = useApp();
  const sync = example ? 'Example data' : local && saveState === 'saved' ? 'Saved on this device' : saveText[saveState];
  const [menu, setMenu] = useState(false);
  const { pathname } = useLocation();
  const inMore = more.some((m) => pathname.startsWith(m.to)) || pathname.startsWith('/formats');

  useEffect(() => {
    setMenu(false);
    window.scrollTo({ top: 0 });
  }, [pathname]);

  return (
    <div className="shell">
      <aside className="rail" aria-label="Main">
        <div className="brand">
          <span className="brand-mark">
            <Icon name="train" size={16} />
          </span>
          Logbook
        </div>
        {[nav, log].map((list, i) => (
          <nav key={i} className="rail-nav" aria-label={i ? 'Log' : 'Main'}>
            {list.map((n) => (
              <NavLink key={n.to} to={n.to} end={'end' in n} className="nav-link">
                <Icon name={n.icon} />
                {n.label}
              </NavLink>
            ))}
          </nav>
        ))}

        <div className="rail-foot">
          <button className="log-btn block" onClick={() => openCapture()}>
            <Icon name="plus" size={18} /> Log entry
          </button>
          <NavLink to="/settings" className="nav-link">
            <Icon name="settings" /> Settings
          </NavLink>
          <div className="sync-state">
            <span className={`led ${saveState}`} /> {sync}
          </div>
        </div>
      </aside>

      <header className="mobile-head">
        <div className="brand" style={{ padding: 0 }}>
          <span className="brand-mark">
            <Icon name="train" size={16} />
          </span>
          Logbook
        </div>
        <span className="sync-state" style={{ padding: 0 }}>
          <span className={`led ${saveState}`} /> {sync}
        </span>
      </header>

      <main className="main">
        {example && (
          <div className="banner">
            <span>You’re looking at made-up example data. Your own logbook is untouched.</span>
            <button className="btn small" onClick={() => setExample(false)}>
              Back to mine
            </button>
          </div>
        )}
        <Outlet />
      </main>

      <nav className="tabbar" aria-label="Main">
        <NavLink to="/" end>
          <Icon name="today" />
          Today
        </NavLink>
        <NavLink to="/train">
          <Icon name="train" />
          Train
        </NavLink>
        <button className="tab-log" onClick={() => openCapture()} aria-label="Log entry">
          <span className="fab">
            <Icon name="plus" size={24} />
          </span>
          Log
        </button>
        <NavLink to="/progress">
          <Icon name="progress" />
          Progress
        </NavLink>
        <button className={inMore ? 'active' : ''} onClick={() => setMenu(true)} aria-expanded={menu}>
          <Icon name="menu" />
          More
        </button>
      </nav>

      {menu && (
        <>
          <div className="scrim" onClick={() => setMenu(false)} />
          <div className="sheet more-sheet" role="dialog" aria-modal="true" aria-label="More pages">
            <div className="sheet-head-row" style={{ padding: '16px 20px 8px' }}>
              <h2>More</h2>
              <button className="btn ghost small" onClick={() => setMenu(false)} aria-label="Close">
                <Icon name="close" size={18} />
              </button>
            </div>
            <nav className="more-list">
              {more.map((m) => (
                <NavLink key={m.to} to={m.to} className="nav-link">
                  <Icon name={m.icon} />
                  {m.label}
                </NavLink>
              ))}
            </nav>
          </div>
        </>
      )}

      {capture.open && <CaptureSheet key={`${capture.projectId}-${capture.formatId}`} />}
      <EntryDrawer />
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
