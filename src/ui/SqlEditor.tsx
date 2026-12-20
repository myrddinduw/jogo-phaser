import { useEffect, useRef } from 'react';
import { EditorView, basicSetup } from 'codemirror';
import { keymap } from '@codemirror/view';
import { Prec } from '@codemirror/state';
import { sql, PostgreSQL } from '@codemirror/lang-sql';
import { oneDark } from '@codemirror/theme-one-dark';
import { auroraSchema } from '../data/schema';

interface Props { initial: string; onChange: (v: string) => void; onRun: () => void }

export function SqlEditor({ initial, onChange, onRun }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const runRef = useRef(onRun);
  const changeRef = useRef(onChange);
  runRef.current = onRun;
  changeRef.current = onChange;

  useEffect(() => {
    const schema = Object.fromEntries(auroraSchema().map((t) => [t.name, t.columns.map((c) => c.name)]));
    const view = new EditorView({
      doc: initial,
      parent: host.current!,
      extensions: [
        basicSetup,
        sql({ dialect: PostgreSQL, schema, upperCaseKeywords: true }),
        oneDark,
        Prec.highest(keymap.of([{ key: 'Mod-Enter', run: () => { runRef.current(); return true; } }])),
        EditorView.updateListener.of((u) => { if (u.docChanged) changeRef.current(u.state.doc.toString()); }),
        EditorView.contentAttributes.of({ 'aria-label': 'Editor SQL' }),
      ],
    });
    return () => view.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div className="editor" ref={host} />;
}
