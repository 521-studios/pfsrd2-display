import { Component } from 'react'

// When an update replaces the edit button that has focus (its value gains or loses a
// highlight, or it sits in text drawn as HTML), focuses the new button for the same path.
// A class, as only getSnapshotBeforeUpdate runs just before the old button goes.
export default class KeepFocus extends Component {
  getSnapshotBeforeUpdate() {
    const button = document.activeElement?.closest('.Monster__edit')
    return button ? { path: button.getAttribute('data-edit'), block: button.closest('.Monster') } : null
  }

  componentDidUpdate(props, state, had) {
    if (!had || document.activeElement !== document.body) return
    const same = [...(had.block?.querySelectorAll('.Monster__edit') || [])].find((b) => b.getAttribute('data-edit') === had.path)
    same?.focus({ preventScroll: true })
  }

  render() {
    return this.props.children
  }
}
