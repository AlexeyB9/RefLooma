export function AnswerText({ content, sourceCount, renderCitation }) {
  const parts = content.replace(/^#{1,4} +/gm, '').split(/(\*\*[^*\n]+\*\*|[^\s[\]*]+[ \t]+\[\d+\]|\[\d+\])/g)
  return <div className="answer-text">
    {parts.map((part, index) => {
      if (part.startsWith('**') && part.endsWith('**')) return <strong key={index}>{part.slice(2, -2)}</strong>
      const citation = /^(?:([^\s[\]*]+)[ \t]+)?\[(\d+)\]$/.exec(part)
      const number = Number(citation?.[2])
      if (number >= 1 && number <= sourceCount) {
        return <span className="citation-pair" key={index}>{citation[1]}{renderCitation(number)}</span>
      }
      return <span key={index}>{part}</span>
    })}
  </div>
}
