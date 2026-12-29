import React from 'react'
import Markdown from './Markdown'
import RuleHost from './RuleHost'

/**
 * Renders the expanded description of a universal monster ability.
 * Shows text, success/failure outcomes if present.
 */
const UMAExpansion = ({ uma }) => {
  if (!uma) return null

  return (
    <div className="Monster__uma-expansion">
      {uma.name ? <div className="Monster__uma-expansion-title"><strong className="Monster__ability-name">{uma.name}</strong></div> : null}
      {uma.frequency ? (
        <div><RuleHost><strong>Frequency</strong> <Markdown text={uma.frequency} links={uma.links} /></RuleHost></div>
      ) : null}
      {uma.trigger ? (
        <div><RuleHost><strong>Trigger</strong> <Markdown text={uma.trigger} links={uma.links} /></RuleHost></div>
      ) : null}
      {uma.requirement || uma.requirements ? (
        <div><RuleHost><strong>Requirements</strong> <Markdown text={uma.requirement || uma.requirements} links={uma.links} /></RuleHost></div>
      ) : null}
      {uma.text ? <RuleHost><Markdown text={uma.text} links={uma.links} /></RuleHost> : null}
      {uma.effect ? (
        <div><RuleHost>{uma.trigger || uma.frequency || uma.requirement || uma.requirements ? <strong>Effect </strong> : null}<Markdown text={uma.effect} links={uma.links} /></RuleHost></div>
      ) : null}
      {uma.critical_success ? (
        <div className="Monster__ability_success">
          <RuleHost><strong>Critical Success</strong> <Markdown text={uma.critical_success} links={uma.links} /></RuleHost>
        </div>
      ) : null}
      {uma.success ? (
        <div className="Monster__ability_success">
          <RuleHost><strong>Success</strong> <Markdown text={uma.success} links={uma.links} /></RuleHost>
        </div>
      ) : null}
      {uma.failure ? (
        <div className="Monster__ability_success">
          <RuleHost><strong>Failure</strong> <Markdown text={uma.failure} links={uma.links} /></RuleHost>
        </div>
      ) : null}
      {uma.critical_failure ? (
        <div className="Monster__ability_success">
          <RuleHost><strong>Critical Failure</strong> <Markdown text={uma.critical_failure} links={uma.links} /></RuleHost>
        </div>
      ) : null}
    </div>
  )
}

export default UMAExpansion
