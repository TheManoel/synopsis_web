import { ChartNoAxesCombined } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import type { RotationBoard, RotationGroup } from '../lib/types'
import { StudyDialog } from './studies/StudyDialog'
import { TimedStudy } from './turns/TimedStudy'

type Props = { board: RotationBoard; group: RotationGroup }

export function TurnStudyButton({ board, group }: Props) {
  const [params, setParams] = useSearchParams()
  const linked = params.get('giro') === group.symbol
  const [open, setOpen] = useState(false)
  function close() {
    setOpen(false)
    if (linked) {
      const next = new URLSearchParams(params)
      next.delete('giro')
      setParams(next, { replace: true })
    }
  }
  return <>
    <button type="button" className="inline-flex items-center gap-1.5 rounded-lg bg-accent-soft px-2 py-1.5 text-xs font-medium text-accent hover:underline"
      aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <ChartNoAxesCombined size={14}/>Estudiar giro
    </button>
    {(open || linked) && <StudyDialog floating title={'Giros del RRG · ' + board.title} close={close}>
      <TimedStudy board={board} group={group}/>
    </StudyDialog>}
  </>
}
