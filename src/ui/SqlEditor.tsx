import { useEffect, useRef } from 'react';
import { EditorView, basicSetup } from 'codemirror';
import { keymap, placeholder } from '@codemirror/view';
import { Prec } from '@codemirror/state';
import { sql, PostgreSQL } from '@codemirror/lang-sql';
import { oneDark } from '@codemirror/theme-one-dark';
import { auroraSchema, type TableSchema } from '../data/schema';
import { docInicialDoEditor, PLACEHOLDER_EDITOR } from './editorTexto';

interface Props {
  initial: string; onChange: (v: string) => void; onRun: () => void; onSubmit?: () => void;
  /** Tabelas do autocompletar (padrão: as do Banco Aurora). */
  tabelas?: TableSchema[];
}

/** Editor SQL. Ctrl/Cmd+Enter executa; Ctrl/Cmd+Shift+Enter entrega. */
export function SqlEditor({ initial, onChange, onRun, onSubmit, tabelas }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const runRef = useRef(onRun);
  const submitRef = useRef(onSubmit);
  const changeRef = useRef(onChange);
  runRef.current = onRun;
  submitRef.current = onSubmit;
  changeRef.current = onChange;

  useEffect(() => {
    const schema = Object.fromEntries((tabelas ?? auroraSchema()).map((t) => [t.name, t.columns.map((c) => c.name)]));
    const view = new EditorView({
      doc: docInicialDoEditor(initial),
      parent: host.current!,
      extensions: [
        basicSetup,
        sql({ dialect: PostgreSQL, schema, upperCaseKeywords: true }),
        oneDark,
        placeholder(PLACEHOLDER_EDITOR),
        // Cor do placeholder com 5,9:1 sobre o fundo do oneDark (o cinza de comentário dava 3,6:1).
        EditorView.theme({ '.cm-placeholder': { color: '#a0a8b8' } }),
        Prec.highest(keymap.of([
          { key: 'Mod-Shift-Enter', run: () => { submitRef.current?.(); return true; } },
          { key: 'Mod-Enter', run: () => { runRef.current(); return true; } },
        ])),
        EditorView.updateListener.of((u) => { if (u.docChanged) changeRef.current(u.state.doc.toString()); }),
        EditorView.contentAttributes.of({ 'aria-label': 'Editor SQL' }),
      ],
    });
    return () => view.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div className="editor" ref={host} />;
}
