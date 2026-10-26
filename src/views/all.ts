/** Every view the selector may pick. Index 0 is the floor: always eligible. */
import { View } from './view';
import { ClassicView } from './classic';

export function createViews(): View[] {
  return [new ClassicView()];
}

export const VIEWS: View[] = createViews();
