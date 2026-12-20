export function Stars({ n }: { n: number }) {
  return <span className="stars" aria-label={`${n} de 3 estrelas`}>{'★'.repeat(n)}{'☆'.repeat(3 - n)}</span>;
}
