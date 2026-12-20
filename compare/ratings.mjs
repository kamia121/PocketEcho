export const questions=['Opening or recording a loop','Finding the LV border','Reviewing motion beat by beat','Overall preference']
export const options=['Test 1','Test 2','Tie','Neither']
export function normalize(values){
  return questions.map((_,i)=>Array.isArray(values)&&options.includes(values[i])?values[i]:'')
}
export function report(values){
  const choices=normalize(values)
  return ['PocketEcho interface comparison','Test 1 = Full viewer','Test 2 = Study preview','',
    ...questions.map((q,i)=>q+' — '+(choices[i]||'Unrated')),''].join('\n')
}
