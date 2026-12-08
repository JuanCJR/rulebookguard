import { describe, expect, it } from 'vite-plus/test';
import {
  findFlowMarkers,
  findMisplacedFlowMarkers,
  findMisplacedMarkers,
  findRuleRegions,
  findRuleTags,
} from '../../src/index.ts';

describe('findRuleTags', () => {
  it('finds tags in line comments of any language', () => {
    const source = [
      '// @rule R-CLI-001',
      '# @rule R-CLI-002',
      '-- @rule R-CLI-003',
      '/* @rule R-CLI-004 */',
      ' * @rule R-CLI-005',
    ].join('\n');

    expect(findRuleTags(source)).toEqual([
      { id: 'R-CLI-001', line: 1 },
      { id: 'R-CLI-002', line: 2 },
      { id: 'R-CLI-003', line: 3 },
      { id: 'R-CLI-004', line: 4 },
      { id: 'R-CLI-005', line: 5 },
    ]);
  });

  it('finds tags in the other comment openers', () => {
    const source = [
      '<!-- @rule R-CLI-001 -->',
      '; @rule R-CLI-002',
      '% @rule R-CLI-003',
      '/** @rule R-CLI-004 */',
      '\t\t## @rule R-CLI-005',
    ].join('\n');

    expect(findRuleTags(source).map((tag) => tag.id)).toEqual([
      'R-CLI-001',
      'R-CLI-002',
      'R-CLI-003',
      'R-CLI-004',
      'R-CLI-005',
    ]);
  });

  // @rule R-LIN-022
  it('ignores tags in a test name, a string or a comment after code', () => {
    const source = [
      "it('rejects a duplicate @rule R-CLI-001', () => {});",
      'const note = "@rule R-CLI-002";',
      "await writeFile(file, '# @rule R-CLI-003\\n');",
      'check(); // @rule R-CLI-004',
    ].join('\n');

    expect(findRuleTags(source)).toEqual([]);
  });

  it('finds only the markers in a comment that follows code', () => {
    const source = [
      "it('rejects a duplicate @rule R-CLI-001', () => {});",
      'const note = "// @rule R-CLI-002";',
      "await writeFile(file, '# @rule R-CLI-003\\n');",
      'check(); // @rule R-CLI-004',
      'x = 1  # @endrule R-CLI-005',
      'SELECT 1; -- @implements R-CLI-006',
      'fetch("http://x") /* @endimplements R-CLI-007 */',
      '// @rule R-CLI-008',
      'url = "http://example.com/@rule R-CLI-009"',
      `s = 'say "hi" // @rule R-CLI-010' + "it's \\"# @rule R-CLI-011\\""`,
    ].join('\n');

    expect(findMisplacedMarkers(source)).toEqual([
      { marker: '@rule', id: 'R-CLI-004', line: 4 },
      { marker: '@endrule', id: 'R-CLI-005', line: 5 },
      { marker: '@implements', id: 'R-CLI-006', line: 6 },
      { marker: '@endimplements', id: 'R-CLI-007', line: 7 },
    ]);
  });
  // @endrule R-LIN-022

  it('finds several tags on one line', () => {
    expect(findRuleTags('// @rule R-CLI-001 @rule R-OPS-010')).toEqual([
      { id: 'R-CLI-001', line: 1 },
      { id: 'R-OPS-010', line: 1 },
    ]);
  });

  it('handles CRLF line endings', () => {
    expect(findRuleTags('x\r\n// @rule R-CLI-001\r\n')).toEqual([{ id: 'R-CLI-001', line: 2 }]);
  });

  it('ignores ids that do not have the R-<PREFIX>-<NNN> shape', () => {
    expect(findRuleTags('// @rule R-CLI-1\n// @rule R-CLI-0012\n// @rule cli-001')).toEqual([]);
  });

  it('ignores @rule inside a longer word or email address', () => {
    expect(findRuleTags('// mail ops@rule R-CLI-001 or @rules R-CLI-002')).toEqual([]);
  });

  it('allows trailing punctuation after the id', () => {
    expect(findRuleTags('// see @rule R-CLI-001.')).toEqual([{ id: 'R-CLI-001', line: 1 }]);
  });
});

describe('findRuleRegions', () => {
  it('pairs each @rule with its @endrule', () => {
    const source = ['// @rule R-CLI-001', 'it()', '// @endrule R-CLI-001'].join('\n');

    expect(findRuleRegions(source)).toEqual({
      regions: [{ id: 'R-CLI-001', line: 1, endLine: 3 }],
      problems: [],
    });
  });

  it('allows nested regions that are properly paired', () => {
    const source = [
      '# @rule R-CLI-001',
      '# @rule R-CLI-002',
      '# @endrule R-CLI-002',
      '# @endrule R-CLI-001',
    ].join('\n');

    expect(findRuleRegions(source).regions).toEqual([
      { id: 'R-CLI-002', line: 2, endLine: 3 },
      { id: 'R-CLI-001', line: 1, endLine: 4 },
    ]);
  });

  it('ignores markers outside comments', () => {
    const source = [
      '// @rule R-CLI-001',
      "const text = '@endrule R-CLI-001 @rule R-CLI-002';",
      '// @endrule R-CLI-001',
    ].join('\n');

    expect(findRuleRegions(source)).toEqual({
      regions: [{ id: 'R-CLI-001', line: 1, endLine: 3 }],
      problems: [],
    });
  });

  it('allows a region on a single line', () => {
    expect(findRuleRegions('// @rule R-CLI-001 x @endrule R-CLI-001')).toEqual({
      regions: [{ id: 'R-CLI-001', line: 1, endLine: 1 }],
      problems: [],
    });
  });

  it('reports a @rule without its @endrule', () => {
    expect(findRuleRegions('// @rule R-CLI-001\nit()')).toEqual({
      regions: [],
      problems: [{ code: 'unclosed-rule-tag', id: 'R-CLI-001', line: 1 }],
    });
  });

  it('reports an @endrule without an open @rule of the same id', () => {
    expect(findRuleRegions('// @endrule R-CLI-001')).toEqual({
      regions: [],
      problems: [{ code: 'unmatched-endrule-tag', id: 'R-CLI-001', line: 1 }],
    });
  });

  it('reports the inner rule of crossed markers as unclosed', () => {
    const source = [
      '// @rule R-CLI-001',
      '// @rule R-CLI-002',
      '// @endrule R-CLI-001',
      '// @endrule R-CLI-002',
    ].join('\n');

    expect(findRuleRegions(source)).toEqual({
      regions: [{ id: 'R-CLI-001', line: 1, endLine: 3 }],
      problems: [
        { code: 'unclosed-rule-tag', id: 'R-CLI-002', line: 2 },
        { code: 'unmatched-endrule-tag', id: 'R-CLI-002', line: 4 },
      ],
    });
  });

  it('matches @endrule with the same boundaries as @rule', () => {
    expect(
      findRuleRegions('// @rule R-CLI-001\n// x@endrule R-CLI-001 @endrules R-CLI-001').problems,
    ).toEqual([{ code: 'unclosed-rule-tag', id: 'R-CLI-001', line: 1 }]);
  });

  it('does not count @endrule as a @rule tag', () => {
    expect(findRuleTags('// @endrule R-CLI-001')).toEqual([]);
  });
});

describe('findRuleRegions for @implements', () => {
  it('pairs each @implements with its @endimplements, on comment lines only', () => {
    const source = [
      '// @implements R-CLI-001',
      'func Create() {',
      '  msg := "@implements R-CLI-009"',
      '}',
      '// @endimplements R-CLI-001',
    ].join('\n');

    expect(findRuleRegions(source, 'implements')).toEqual({
      regions: [{ id: 'R-CLI-001', line: 1, endLine: 5 }],
      problems: [],
    });
  });

  it('reports an unclosed @implements and a stray @endimplements', () => {
    expect(
      findRuleRegions('# @implements R-CLI-001\n# @endimplements R-CLI-002', 'implements').problems,
    ).toEqual([
      { code: 'unclosed-implements-tag', id: 'R-CLI-001', line: 1 },
      { code: 'unmatched-endimplements-tag', id: 'R-CLI-002', line: 2 },
    ]);
  });

  it('keeps @rule and @implements markers apart', () => {
    const source = '// @rule R-CLI-001\n// @implements R-CLI-002\n// @endrule R-CLI-001';

    expect(findRuleRegions(source)).toEqual({
      regions: [{ id: 'R-CLI-001', line: 1, endLine: 3 }],
      problems: [],
    });
    expect(findRuleRegions(source, 'implements').problems).toEqual([
      { code: 'unclosed-implements-tag', id: 'R-CLI-002', line: 2 },
    ]);
    expect(findRuleTags('// @implements R-CLI-001')).toEqual([]);
  });
});

describe('findFlowMarkers', () => {
  it('pairs @flow regions and gives each @step its innermost open flow', () => {
    const source = [
      '// @flow F-TKT-001',
      "test('crear', () => {",
      '  // @step S1',
      '  # @step S2 @step S3',
      '  /* @flow F-AGE-001 */',
      '  // @step S1',
      '  /* @endflow F-AGE-001 */',
      '  // @step S4',
      '});',
      '// @endflow F-TKT-001',
    ].join('\n');

    expect(findFlowMarkers(source)).toEqual({
      regions: [
        { id: 'F-AGE-001', line: 5, endLine: 7 },
        { id: 'F-TKT-001', line: 1, endLine: 10 },
      ],
      steps: [
        { flow: 'F-TKT-001', id: 'S1', line: 3 },
        { flow: 'F-TKT-001', id: 'S2', line: 4 },
        { flow: 'F-TKT-001', id: 'S3', line: 4 },
        { flow: 'F-AGE-001', id: 'S1', line: 6 },
        { flow: 'F-TKT-001', id: 'S4', line: 8 },
      ],
      problems: [],
    });
  });

  it('reports an unclosed @flow, a stray @endflow and a @step outside any flow', () => {
    const source = [
      '// @step S1',
      '// @endflow F-TKT-001',
      '// @flow F-AGE-001',
      '// @step S2',
    ].join('\n');

    expect(findFlowMarkers(source)).toEqual({
      regions: [],
      steps: [{ flow: 'F-AGE-001', id: 'S2', line: 4 }],
      problems: [
        { code: 'step-outside-flow', id: 'S1', line: 1 },
        { code: 'unmatched-endflow-tag', id: 'F-TKT-001', line: 2 },
        { code: 'unclosed-flow-tag', id: 'F-AGE-001', line: 3 },
      ],
    });
  });

  it('counts markers only on comment lines, and finds those after code', () => {
    const source = [
      "test('@flow F-TKT-001', () => {}); // @step S1",
      "const name = '// @flow F-TKT-001';",
      'run(); // @flow F-TKT-001',
    ].join('\n');

    expect(findFlowMarkers(source)).toEqual({ regions: [], steps: [], problems: [] });
    expect(findMisplacedFlowMarkers(source)).toEqual([
      { marker: '@step', id: 'S1', line: 1 },
      { marker: '@flow', id: 'F-TKT-001', line: 3 },
    ]);
  });
});
