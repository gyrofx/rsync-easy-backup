// Lint rules of this project, loaded through plugins in bunfig.toml.

const hoistedDefinitions = new Set([
  'FunctionDeclaration',
  'TSDeclareFunction',
  'TSTypeAliasDeclaration',
  'TSInterfaceDeclaration',
])

export default {
  meta: { name: 'project' },
  rules: {
    'step-down': stepDown(),
  },
}

// A file reads from the abstract down to the concrete: a function or type sits below the first code
// that uses it. A declaration that is only used by code that it uses itself (recursion through other
// declarations) is left alone.
function stepDown() {
  return {
    meta: { type: 'suggestion', schema: [] },
    create: (context) => ({ 'Program:exit': (program) => reportStepDownViolations(context, program) }),
  }
}

function reportStepDownViolations(context, program) {
  const declarations = moduleDeclarations(context.sourceCode.scopeManager, program)
  const usedStatements = usedStatementsByStatement(declarations)
  for (const declaration of declarations) {
    if (!declaration.hoisted || declaration.users.size === 0) continue
    const firstUser = Math.min(...declaration.users)
    if (
      firstUser > declaration.statement &&
      !reaches(usedStatements, declaration.statement, firstUser)
    ) {
      context.report({
        node: declaration.identifier,
        message: stepDownMessage(declaration, program.body[firstUser]),
      })
    }
  }
}

function moduleDeclarations(scopeManager, program) {
  const scope =
    scopeManager.globalScope.childScopes.find((child) => child.type === 'module') ??
    scopeManager.globalScope
  return scope.variables
    .filter((variable) => variable.defs.length > 0 && variable.defs[0].type !== 'ImportBinding')
    .map((variable) => moduleDeclaration(variable, program))
}

function moduleDeclaration(variable, program) {
  const ownStatements = new Set(
    variable.defs.map((definition) => statementIndex(program, definition.name)),
  )
  const statement = Math.min(...ownStatements)
  return {
    name: variable.name,
    identifier: variable.defs[0].name,
    statement,
    hoisted: variable.defs.every((definition) => hoistedDefinitions.has(definition.node.type)),
    users: userStatements(variable, program, ownStatements),
  }
}

function userStatements(variable, program, ownStatements) {
  const users = variable.references.map((reference) => statementIndex(program, reference.identifier))
  return new Set(users.filter((user) => !ownStatements.has(user) && !isReexport(program.body[user])))
}

function isReexport(statement) {
  if (statement.type === 'ExportNamedDeclaration') return !statement.declaration
  return statement.type === 'ExportDefaultDeclaration' && statement.declaration.type === 'Identifier'
}

function statementIndex(program, node) {
  let low = 0
  let high = program.body.length - 1
  while (low < high) {
    const middle = Math.ceil((low + high) / 2)
    if (program.body[middle].range[0] <= node.range[0]) low = middle
    else high = middle - 1
  }
  return low
}

function usedStatementsByStatement(declarations) {
  const usedStatements = new Map()
  for (const declaration of declarations) {
    for (const user of declaration.users) {
      usedStatements.set(user, (usedStatements.get(user) ?? new Set()).add(declaration.statement))
    }
  }
  return usedStatements
}

function reaches(usedStatements, from, to) {
  const visited = new Set()
  const pending = [from]
  while (pending.length > 0) {
    const statement = pending.pop()
    if (statement === to) return true
    if (visited.has(statement)) continue
    visited.add(statement)
    pending.push(...(usedStatements.get(statement) ?? []))
  }
  return false
}

function stepDownMessage(declaration, firstUser) {
  return `Move ${declaration.name} below its first user on line ${firstUser.loc.start.line}: a file reads from the abstract down to the concrete.`
}
