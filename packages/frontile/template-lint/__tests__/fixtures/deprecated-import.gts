import Component from '@glimmer/component';
import { Button, ButtonGroup } from '@frontile/buttons';
import { Badge } from 'frontile';

export default class Example extends Component {
  <template>
    <ButtonGroup><Button>Save</Button></ButtonGroup>
  </template>
}

export const Other = <template>
  <Badge>New</Badge>
</template>;
