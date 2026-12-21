import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { render } from '@ember/test-helpers';
import { SimpleTable } from 'frontile';
import { hash } from '@ember/helper';

interface TestItem {
  id: string;
  name: string;
  email: string;
  role: string;
}

module(
  'Integration | Component | SimpleTable | @frontile/collections',
  function (hooks) {
    setupRenderingTest(hooks);

    test('it renders the anatomy attributes with the wrapper (default)', async function (assert) {
      await render(
        <template>
          <SimpleTable as |t|>
            <t.Header>
              <t.Column>ID</t.Column>
            </t.Header>
            <t.Body>
              <t.Row>
                <t.Cell>1</t.Cell>
              </t.Row>
            </t.Body>
          </SimpleTable>
        </template>
      );

      // SimpleTable is its own independently-public component (own doc, own
      // tests) sharing the `table` theme config with `Table`. When used
      // standalone, its `<table>` element -- not the wrapper div -- is the
      // anatomy root: it is the element `...attributes` targets, and the
      // wrapper div's only child in this configuration. There must be
      // exactly one `data-component="table"` element.
      assert.dom('[data-component="table"]').exists({ count: 1 });
      assert.dom('[data-component="table"]').hasAttribute('data-part', 'table');
      assert.dom('[data-part="wrapper"]').exists();
    });

    test('it renders the anatomy attributes without the wrapper', async function (assert) {
      await render(
        <template>
          <SimpleTable @hasWrapper={{false}} as |t|>
            <t.Header>
              <t.Column>ID</t.Column>
            </t.Header>
            <t.Body>
              <t.Row>
                <t.Cell>1</t.Cell>
              </t.Row>
            </t.Body>
          </SimpleTable>
        </template>
      );

      // With no wrapper, the `<table>` element is both the anatomy root and
      // the only element rendered at that level.
      assert.dom('[data-component="table"]').exists({ count: 1 });
      assert.dom('[data-component="table"]').hasAttribute('data-part', 'table');
      assert.dom('[data-part="wrapper"]').doesNotExist();
    });

    test('it renders basic table structure with manual composition', async function (assert) {
      const items: TestItem[] = [
        { id: '1', name: 'John Doe', email: 'john@example.com', role: 'admin' },
        { id: '2', name: 'Jane Smith', email: 'jane@example.com', role: 'user' }
      ];

      await render(
        <template>
          <SimpleTable as |t|>
            <t.Header>
              <t.Column>ID</t.Column>
              <t.Column>Name</t.Column>
              <t.Column>Email</t.Column>
            </t.Header>
            <t.Body>
              {{#each items as |item|}}
                <t.Row>
                  <t.Cell>{{item.id}}</t.Cell>
                  <t.Cell>{{item.name}}</t.Cell>
                  <t.Cell>{{item.email}}</t.Cell>
                </t.Row>
              {{/each}}
            </t.Body>
          </SimpleTable>
        </template>
      );

      assert.dom('[data-component="table"]').exists();
      assert.dom('[data-part="thead"]').exists();
      assert.dom('[data-part="tbody"]').exists();

      // Check static columns
      assert.dom('[data-part="th"]').exists({ count: 3 });

      // Check rows
      assert.dom('[data-part="tbody"] [data-part="tr"]').exists({ count: 2 });

      // Check cells content
      const cells = document.querySelectorAll('[data-part="td"]');
      assert.dom(cells[0]).containsText('1');
      assert.dom(cells[1]).containsText('John Doe');
      assert.dom(cells[2]).containsText('john@example.com');
      assert.dom(cells[3]).containsText('2');
      assert.dom(cells[4]).containsText('Jane Smith');
      assert.dom(cells[5]).containsText('jane@example.com');
    });

    test('it supports custom header composition', async function (assert) {
      const items: TestItem[] = [
        { id: '1', name: 'John Doe', email: 'john@example.com', role: 'admin' }
      ];

      await render(
        <template>
          <SimpleTable as |t|>
            <t.Header @class="custom-header">
              <t.Column @class="custom-column">ID (Custom)</t.Column>
              <t.Column @class="custom-column">Name (Custom)</t.Column>
            </t.Header>
            <t.Body>
              {{#each items as |item|}}
                <t.Row>
                  <t.Cell>{{item.id}}</t.Cell>
                  <t.Cell>{{item.name}}</t.Cell>
                </t.Row>
              {{/each}}
            </t.Body>
          </SimpleTable>
        </template>
      );

      assert.dom('[data-component="table"]').exists();
      assert.dom('thead.custom-header').exists();
      assert.dom('th.custom-column').exists({ count: 2 });
      assert.dom('th.custom-column').containsText('ID (Custom)');
    });

    test('it supports custom cell composition', async function (assert) {
      const items: TestItem[] = [
        { id: '1', name: 'John Doe', email: 'john@example.com', role: 'admin' }
      ];

      await render(
        <template>
          <SimpleTable as |t|>
            <t.Header>
              <t.Column>ID</t.Column>
              <t.Column>Name</t.Column>
            </t.Header>
            <t.Body>
              {{#each items as |item|}}
                <t.Row>
                  <t.Cell @class="custom-cell">Custom: {{item.id}}</t.Cell>
                  <t.Cell @class="custom-cell">Custom: {{item.name}}</t.Cell>
                </t.Row>
              {{/each}}
            </t.Body>
          </SimpleTable>
        </template>
      );

      assert.dom('[data-component="table"]').exists();
      assert.dom('td.custom-cell').exists({ count: 2 });
      assert.dom('td.custom-cell').containsText('Custom: 1');
    });

    test('it applies basic custom classes', async function (assert) {
      await render(
        <template>
          <SimpleTable @classes={{hash table="custom-table-class"}} as |t|>
            <t.Header>
              <t.Column>Name</t.Column>
            </t.Header>
            <t.Body>
              <t.Row>
                <t.Cell>Content</t.Cell>
              </t.Row>
            </t.Body>
          </SimpleTable>
        </template>
      );

      assert.dom('[data-component="table"].custom-table-class').exists();
    });

    test('it supports footer composition', async function (assert) {
      await render(
        <template>
          <SimpleTable as |t|>
            <t.Header>
              <t.Column>Name</t.Column>
            </t.Header>
            <t.Body>
              <t.Row>
                <t.Cell>John</t.Cell>
              </t.Row>
            </t.Body>
            <t.Footer>
              <t.Column>Total: 1 item</t.Column>
            </t.Footer>
          </SimpleTable>
        </template>
      );

      assert.dom('[data-component="table"]').exists();
      assert.dom('[data-part="thead"]').exists();
      assert.dom('[data-part="tbody"]').exists();
      assert.dom('[data-part="tfoot"]').exists();
      assert
        .dom('[data-part="tfoot"] [data-part="th"]')
        .containsText('Total: 1 item');
    });

    test('it supports size variants', async function (assert) {
      await render(
        <template>
          <SimpleTable @size="sm" as |t|>
            <t.Header>
              <t.Column>Name</t.Column>
            </t.Header>
            <t.Body>
              <t.Row>
                <t.Cell>Content</t.Cell>
              </t.Row>
            </t.Body>
          </SimpleTable>
        </template>
      );

      // The table should render successfully with size variant
      assert.dom('[data-component="table"]').exists();
      assert.dom('[data-part="td"]').exists();
    });

    test('it supports layout variants', async function (assert) {
      await render(
        <template>
          <SimpleTable @layout="fixed" as |t|>
            <t.Header>
              <t.Column>Name</t.Column>
            </t.Header>
            <t.Body>
              <t.Row>
                <t.Cell>Content</t.Cell>
              </t.Row>
            </t.Body>
          </SimpleTable>
        </template>
      );

      // The table should render successfully with layout variant
      assert.dom('[data-component="table"]').exists();
      assert.dom('[data-part="td"]').exists();
    });

    test('it supports striped variant', async function (assert) {
      await render(
        <template>
          <SimpleTable @isStriped={{true}} as |t|>
            <t.Header>
              <t.Column>Name</t.Column>
            </t.Header>
            <t.Body>
              <t.Row>
                <t.Cell>Content</t.Cell>
              </t.Row>
            </t.Body>
          </SimpleTable>
        </template>
      );

      // The table should render successfully with striped variant
      assert.dom('[data-component="table"]').exists();
      assert.dom('[data-part="td"]').exists();
    });

    test('it supports loading state', async function (assert) {
      await render(
        <template>
          <SimpleTable @isLoading={{true}} as |t|>
            <t.Header>
              <t.Column>Name</t.Column>
            </t.Header>
            <t.Body>
              <t.Row>
                <t.Cell>Content</t.Cell>
              </t.Row>
            </t.Body>
          </SimpleTable>
        </template>
      );

      // The table should render successfully with loading state
      assert.dom('[data-component="table"]').exists();
      assert.dom('[data-component="table"][data-loading="true"]').exists();
      assert.dom('[data-part="td"]').exists();
    });

    test('it supports loading state with color variants', async function (assert) {
      const colors = [
        'default',
        'primary',
        'success',
        'warning',
        'danger'
      ] as const;

      for (const color of colors) {
        // Re-render with each color variant
        await render(
          <template>
            <SimpleTable @isLoading={{true}} @loadingColor={{color}} as |t|>
              <t.Header>
                <t.Column>Name</t.Column>
              </t.Header>
              <t.Body>
                <t.Row>
                  <t.Cell>Content for {{color}}</t.Cell>
                </t.Row>
              </t.Body>
            </SimpleTable>
          </template>
        );

        // The table should render successfully with loading color variant
        assert.dom('[data-component="table"]').exists();
        assert.dom('[data-component="table"][data-loading="true"]').exists();
        assert.dom('[data-part="td"]').containsText(`Content for ${color}`);
      }
    });

    test('a Cell yielded from Row respects the table size', async function (assert) {
      await render(
        <template>
          <SimpleTable @size="sm" as |t|>
            <t.Body>
              <t.Row as |r|>
                <r.Cell data-test-id="nested-cell">Nested</r.Cell>
              </t.Row>
            </t.Body>
          </SimpleTable>
        </template>
      );

      // The `sm` size variant sets `px-3 py-2` on td (no shorthand/longhand
      // ambiguity like `p-4` vs `px`/`py`), distinguishing it from the `md`
      // default's `p-4`.
      assert.dom('[data-test-id="nested-cell"]').hasClass('px-3');
      assert.dom('[data-test-id="nested-cell"]').hasClass('py-2');
      assert.dom('[data-test-id="nested-cell"]').hasClass('text-body-2xs');
    });

    test('a Cell yielded from Row respects table classes.td', async function (assert) {
      await render(
        <template>
          <SimpleTable @classes={{hash td="custom-td-class"}} as |t|>
            <t.Body>
              <t.Row as |r|>
                <r.Cell data-test-id="nested-cell">Nested</r.Cell>
              </t.Row>
            </t.Body>
          </SimpleTable>
        </template>
      );

      assert.dom('[data-test-id="nested-cell"]').hasClass('custom-td-class');
    });

    test('a Row yielded from Body respects the table size', async function (assert) {
      await render(
        <template>
          <SimpleTable @size="sm" as |t|>
            <t.Body as |b|>
              <b.Row as |r|>
                <r.Cell data-test-id="nested-cell">Nested</r.Cell>
              </b.Row>
            </t.Body>
          </SimpleTable>
        </template>
      );

      // The `sm` size variant sets `px-3 py-2` on td (no shorthand/longhand
      // ambiguity like `p-4` vs `px`/`py`), distinguishing it from the `md`
      // default's `p-4`.
      assert.dom('[data-test-id="nested-cell"]').hasClass('px-3');
      assert.dom('[data-test-id="nested-cell"]').hasClass('py-2');
      assert.dom('[data-test-id="nested-cell"]').hasClass('text-body-2xs');
    });

    test('a Row yielded from Body respects table classes.td', async function (assert) {
      await render(
        <template>
          <SimpleTable @classes={{hash td="custom-td-class"}} as |t|>
            <t.Body as |b|>
              <b.Row as |r|>
                <r.Cell data-test-id="nested-cell">Nested</r.Cell>
              </b.Row>
            </t.Body>
          </SimpleTable>
        </template>
      );

      assert.dom('[data-test-id="nested-cell"]').hasClass('custom-td-class');
    });

    test('a Cell yielded from Body respects the table size', async function (assert) {
      await render(
        <template>
          <SimpleTable @size="sm" as |t|>
            <t.Body as |b|>
              <tr>
                <b.Cell data-test-id="nested-cell">Nested</b.Cell>
              </tr>
            </t.Body>
          </SimpleTable>
        </template>
      );

      assert.dom('[data-test-id="nested-cell"]').hasClass('px-3');
      assert.dom('[data-test-id="nested-cell"]').hasClass('py-2');
      assert.dom('[data-test-id="nested-cell"]').hasClass('text-body-2xs');
    });

    test('a Cell yielded from Body respects table classes.td', async function (assert) {
      await render(
        <template>
          <SimpleTable @classes={{hash td="custom-td-class"}} as |t|>
            <t.Body as |b|>
              <tr>
                <b.Cell data-test-id="nested-cell">Nested</b.Cell>
              </tr>
            </t.Body>
          </SimpleTable>
        </template>
      );

      assert.dom('[data-test-id="nested-cell"]').hasClass('custom-td-class');
    });

    test('a Column respects table classes.th', async function (assert) {
      await render(
        <template>
          <SimpleTable @classes={{hash th="custom-th-class"}} as |t|>
            <t.Header>
              <t.Column data-test-id="column">Name</t.Column>
            </t.Header>
          </SimpleTable>
        </template>
      );

      assert.dom('[data-test-id="column"]').hasClass('custom-th-class');
    });

    test('a Column yielded from Header respects table classes.th', async function (assert) {
      await render(
        <template>
          <SimpleTable @classes={{hash th="custom-th-class"}} as |t|>
            <t.Header as |h|>
              <h.Column data-test-id="nested-column">Name</h.Column>
            </t.Header>
          </SimpleTable>
        </template>
      );

      assert.dom('[data-test-id="nested-column"]').hasClass('custom-th-class');
    });

    test('a Column yielded from Footer respects table classes.th', async function (assert) {
      await render(
        <template>
          <SimpleTable @classes={{hash th="custom-th-class"}} as |t|>
            <t.Footer as |f|>
              <f.Column data-test-id="nested-column">Total</f.Column>
            </t.Footer>
          </SimpleTable>
        </template>
      );

      assert.dom('[data-test-id="nested-column"]').hasClass('custom-th-class');
    });

    test('a Column yielded from Header respects the table size', async function (assert) {
      await render(
        <template>
          <SimpleTable @size="sm" as |t|>
            <t.Header as |h|>
              <h.Column data-test-id="nested-column">Name</h.Column>
            </t.Header>
          </SimpleTable>
        </template>
      );

      // `sm` sets `h-10 text-label-2xs` on th, the `md` default `h-12
      // text-label-xs`.
      assert.dom('[data-test-id="nested-column"]').hasClass('h-10');
      assert.dom('[data-test-id="nested-column"]').hasClass('text-label-2xs');
    });
  }
);
