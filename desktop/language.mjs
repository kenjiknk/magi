// Small models drift into the language of their instructions unless the right one is named.
const words = {
  English: 'the and you your is are of to do does would should will my with if it this that for',
  Portuguese: 'você não uma um para com que seu sua meu minha devo de do da os as ele ela em ao é mas',
  Spanish: 'usted tú una un para con que su mi debo de del el la los las en al es pero por y',
  French: 'vous tu une un pour avec que son sa mon ma dois de du le la les des en au est mais et',
  German: 'du sie ein eine für mit dass mein meine soll ich der die das und ist nicht aber den dem',
  Italian: 'tu lei una un per con che suo mio mia devo di del il lo la gli le in al è ma non e',
}
const lists = Object.entries(words).map(([name, list]) => [name, new Set(list.split(' '))])

/** The language of a proposal, or undefined when it is not clear. */
export function languageOf(text) {
  if (/[\u3040-\u30ff]/.test(text)) return 'Japanese'
  if (/[\uac00-\ud7af]/.test(text)) return 'Korean'
  const found = text.toLowerCase().match(/\p{L}+/gu) ?? []
  const [first, second] = lists
    .map(([name, list]) => ({ name, hits: found.filter((word) => list.has(word)).length }))
    .sort((a, b) => b.hits - a.hits)
  return first.hits >= 2 && first.hits > second.hits ? first.name : undefined
}
