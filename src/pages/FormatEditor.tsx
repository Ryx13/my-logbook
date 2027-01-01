import { Link, useNavigate, useParams } from 'react-router-dom';
import { useState } from 'react';
import type { Field, FieldType } from '../data/types';
import { formatById, projectById } from '../data/derive';
import { useApp } from '../state';
import { Icon } from '../components/Icon';

const TYPES: [FieldType, string][] = [
  ['text', 'Short text'],
  ['longtext', 'Long text'],
  ['number', 'Number'],
  ['duration', 'Duration'],
  ['select', 'Pick one'],
  ['tags', 'Tags'],
  ['checkbox', 'Yes / no'],
  ['rating', 'Rating'],
  ['link', 'Link'],
  ['computed', 'Calculated'],
];

export function FormatEditor() {
  const { id = '' } = useParams();
  const { notify, upsertFormat } = useApp();
  const navigate = useNavigate();
  const format = formatById(id);
  const [fields, setFields] = useState<Field[]>(format?.fields ?? []);
  const [name, setName] = useState(format?.name ?? '');
  const [title, setTitle] = useState(format?.titleField ?? '');
  if (!format) return <p className="empty">That format doesn't exist.</p>;
  const project = projectById(format.projectId);
  const headline = fields.some((f) => f.id === title) ? title : (fields[0]?.id ?? '');
  const dirty = JSON.stringify(fields) !== JSON.stringify(format.fields) || name !== format.name || headline !== format.titleField;
  const save = () => {
    if (!name.trim() || !fields.length) return notify('A format needs a name and at least one field');
    const version = format.version + 1;
    upsertFormat({
      ...format,
      name: name.trim(),
      fields,
      titleField: headline,
      version,
      history: [...format.history, { version, date: new Date().toISOString().slice(0, 10), note: `Fields: ${fields.map((f) => f.name).join(', ')}.` }],
    });
    notify(`Saved as version ${version}`);
  };

  const update = (i: number, patch: Partial<Field>) =>
    setFields((fs) => fs.map((f, j) => (j === i ? { ...f, ...patch } : f)));

  return (
    <div className={`pc-${project?.color}`}>
      <p className="hint" style={{ marginBottom: 8 }}>
        <Link to={`/projects/${project?.id}`}>{project?.name}</Link> / Formats
      </p>
      <div className="page-head">
        <div>
          <input className="input h1-input" aria-label="Format name" value={name} onChange={(e) => setName(e.target.value)} />
          <p className="sub">
            Version {format.version}. Existing entries keep the version they were written under.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn ghost" onClick={() => { setFields(format.fields); setName(format.name); setTitle(format.titleField); }} disabled={!dirty}>
            Discard
          </button>
          <button
            className="btn primary"
            disabled={!dirty}
            onClick={save}
          >
            Save as version {format.version + 1}
          </button>
        </div>
      </div>

      <div className="grid-2">
        <section>
          <div className="field-editor">
            {fields.map((f, i) => (
              <div key={f.id} className="field-editor-row">
                <span className="grip" aria-hidden>
                  <Icon name="grip" size={16} />
                </span>
                <input
                  className="input"
                  value={f.name}
                  aria-label="Field name"
                  onChange={(e) => update(i, { name: e.target.value })}
                />
                <select
                  className="select"
                  value={f.type}
                  aria-label="Field type"
                  onChange={(e) => update(i, { type: e.target.value as FieldType })}
                >
                  {TYPES.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
                <label className="check req" style={{ fontWeight: 400, fontSize: '0.88rem' }}>
                  <input
                    type="checkbox"
                    checked={!!f.required}
                    onChange={(e) => update(i, { required: e.target.checked })}
                  />
                  Required
                </label>
                <button
                  className="btn ghost small"
                  aria-label={`Remove ${f.name}`}
                  onClick={() => setFields((fs) => fs.filter((_, j) => j !== i))}
                >
                  <Icon name="trash" size={16} />
                </button>
              </div>
            ))}
          </div>
          <button
            className="btn"
            style={{ marginTop: 12 }}
            onClick={() =>
              setFields((fs) => [...fs, { id: `f${Date.now().toString(36)}`, name: 'New field', type: 'text' }])
            }
          >
            <Icon name="plus" size={16} /> Add field
          </button>
          {fields
            .filter((f) => f.type === 'select')
            .map((f) => (
              <label key={f.id} className="opt-edit">
                <span className="label">Choices for {f.name}</span>
                <input
                  className="input"
                  placeholder="Comma separated"
                  defaultValue={(f.options ?? []).join(', ')}
                  onBlur={(e) => update(fields.indexOf(f), { options: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })}
                />
              </label>
            ))}
          <label className="opt-edit">
            <span className="label">Headline field</span>
            <select className="select" value={headline} onChange={(e) => setTitle(e.target.value)}>
              {fields.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </label>
          {fields.some((f) => f.type === 'computed') && (
            <div className="panel" style={{ marginTop: 20 }}>
              <h3 style={{ marginBottom: 8 }}>Calculated fields</h3>
              {fields
                .filter((f) => f.type === 'computed')
                .map((f) => (
                  <div key={f.id}>
                    <label className="label" htmlFor={`expr-${f.id}`}>
                      {f.name}
                    </label>
                    <input
                      id={`expr-${f.id}`}
                      className="input code"
                      value={f.expr ?? ''}
                      onChange={(e) => update(fields.indexOf(f), { expr: e.target.value })}
                    />
                    <p className="hint" style={{ marginTop: 6 }}>
                      Multiply two number fields by their ids, e.g. {fields.filter((x) => x.type === 'number').map((x) => x.id).join(' * ') || 'rounds * reps'}.
                    </p>
                  </div>
                ))}
            </div>
          )}
        </section>

        <aside className="stack">
          <section className="panel">
            <h2 style={{ marginBottom: 14 }}>Version history</h2>
            <ul className="version-list">
              {[...format.history].reverse().map((v) => (
                <li key={v.version}>
                  <span className="v">v{v.version}</span>
                  <span>
                    {v.note}
                    <span className="when" style={{ display: 'block' }}>
                      {new Date(v.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}
                    </span>
                  </span>
                </li>
              ))}
              {dirty && (
                <li>
                  <span className="v">v{format.version + 1}</span>
                  <span className="hint">Unsaved changes</span>
                </li>
              )}
            </ul>
          </section>
          <button
            className="btn ghost"
            onClick={() => {
              upsertFormat({ ...format, archived: true });
              notify(`${format.name} retired. Old entries keep it.`);
              navigate(`/projects/${format.projectId}`);
            }}
          >
            <Icon name="trash" size={16} /> Retire this format
          </button>
          <p className="notice">
            Removing a field hides it from new entries. Old entries still show it, because they were written under an
            earlier version.
          </p>
        </aside>
      </div>
    </div>
  );
}
