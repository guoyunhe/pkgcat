import { Group } from '@mantine/core'

import {
  findProgrammingLanguage,
  programmingLanguageIcon,
} from '../../../shared/programming_languages'

type ProgrammingLanguageProps = {
  code: string
  iconSize?: number
}

export default function ProgrammingLanguage({ code, iconSize = 20 }: ProgrammingLanguageProps) {
  const language = findProgrammingLanguage(code)
  if (!language) return code

  const icon = programmingLanguageIcon(language.code)
  return (
    <Group gap='xs' wrap='nowrap'>
      {icon && <img alt='' height={iconSize} src={icon} width={iconSize} />}
      <span>{language.name}</span>
    </Group>
  )
}
