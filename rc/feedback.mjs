const fields=[
  ['How did you try it?', ['Phone camera','Phone file','Computer file','Window capture']],
  ['What worked well?', ['Framing','Opening video','Interval selection','Playback','LV tracing','Phase comparison','Nothing yet']],
  ['Where did you get stuck?', ['Camera setup','File format','Choosing a segment','Finding controls','Small buttons','Screen too busy','Slow processing','Missing border','Incorrect contour','Unclear results','No issues']],
  ['What would improve it?', ['Fewer steps','Larger video','Better framing help','Easier trimming','Clearer overlays','Better phase selection','Other views']],
  ['Could you complete the task?', ['On my own','With help','Unable to finish']]
]
export function feedbackText(values){
  return ['PocketEcho RC 1 · Interface feedback',...fields.map(([q,choices],i)=>
    q+' '+(choices.filter(s=>values.has(i+'/'+s)).join(', ')||'Unanswered')),''].join('\n')
}
export function setupFeedback(){
  const get=id=>document.getElementById(id)
  const panel=get('survey'),answers=new Set(),save=get('saveSurvey')
  const message=text=>get('saveNote').textContent=text
  fields.forEach(([title,options],i)=>{
    const group=document.createElement('fieldset')
    const legend=document.createElement('legend')
    legend.textContent=title
    group.append(legend)
    for(const option of options){
      const label=document.createElement('label')
      const input=document.createElement('input')
      input.type=i===4?'radio':'checkbox'
      input.name='group'+i
      input.value=i+'/'+option
      input.onchange=()=>{
        const exclusive=['Nothing yet','No issues']
        for(const other of group.querySelectorAll('input')){
          if(input.checked&&other!==input&&(exclusive.includes(option)||exclusive.some(s=>other.value===i+'/'+s)))other.checked=false
          if(other.checked)answers.add(other.value)
          else answers.delete(other.value)
        }
        save.disabled=!answers.size
        message('Save a plain text file to give to your instructor. Nothing is sent automatically.')
      }
      label.append(input,document.createTextNode(option))
      group.append(label)
    }
    get('questions').append(group)
  })
  get('feedback').onclick=()=>panel.showModal()
  get('closeSurvey').onclick=()=>panel.close()
  get('resetSurvey').onclick=()=>{
    for(const el of panel.querySelectorAll('input'))el.checked=false
    answers.clear()
    save.disabled=true
    message('Answers cleared. Any downloaded files remain on your device.')
  }
  save.onclick=()=>{
    const a=document.createElement('a')
    a.download='PocketEcho-RC1-feedback.txt'
    a.href=URL.createObjectURL(new Blob([feedbackText(answers)],{type:'text/plain;charset=utf-8'}))
    panel.append(a);a.click();a.remove()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000)
    message('Download requested. Check your downloads. Clear the answers before the next tester.')
  }
}
