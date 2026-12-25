import React from 'react'

// Source line from sources[0], as for templates. Corpus records (schema 1.4 on)
// also carry corpus {book, page, printing}: book is the PZO code naming the
// exact PDF and printing, so it renders as provenance, never as the source.
const SourceLines = ({ sources, corpus }) => {
  const src = sources && sources[0]
  const hasCorpus = corpus && corpus.book
  if (!src && !hasCorpus) { return null }
  return (
    <div className='Monster__source'>
      {src ? (
        <div>Source: {src.name}{src.page ? `, pg. ${src.page}` : ''}</div>
      ) : null}
      {hasCorpus ? (
        <div>
          Corpus: {corpus.book}
          {corpus.page ? `, pg. ${corpus.page}` : ''}
          {corpus.printing && corpus.printing !== 'unknown' ? `, printing ${corpus.printing}` : ''}
        </div>
      ) : null}
    </div>
  )
}

export default SourceLines
