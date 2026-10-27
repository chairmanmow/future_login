/** Every view the selector may pick. Index 0 is the floor: always eligible. */
import { View } from './view';
import { ClassicView } from './classic';
import { ColdStartView } from './coldstart';
import { DoormanView } from './doorman';
import { DeparturesView } from './departures';
import { VaultView } from './vault';
import { TunerView } from './tuner';
import { ArcadeView } from './arcade';
import { StackView } from './stack';
import { OrbitView } from './orbit';
import { PondView } from './pond';
import { NeonView } from './neon';
import { LighthouseView } from './lighthouse';
import { SwitchboardView } from './switchboard';
import { MarqueeView } from './marquee';
import { PlatformView } from './platform';
import { DarkroomView } from './darkroom';
import { CampfireView } from './campfire';
import { StormView } from './storm';
import { NewsroomView } from './newsroom';

export function createViews(): View[] {
  return [
    new ClassicView(), new ColdStartView(), new DoormanView(), new DeparturesView(), new VaultView(),
    new TunerView(), new ArcadeView(), new StackView(), new OrbitView(), new PondView(), new NeonView(),
    new LighthouseView(), new SwitchboardView(), new MarqueeView(), new PlatformView(), new DarkroomView(), new CampfireView(), new StormView(), new NewsroomView(),
  ];
}

export const VIEWS: View[] = createViews();
