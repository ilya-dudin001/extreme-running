import type { LocationModule } from '../mission';
import * as rooftops from './l01_rooftops';
import * as park from './l02_park';
import * as downtown from './l03_downtown';
import * as warehouse from './l04_warehouse';
import * as railway from './l05_railway';
import * as riverside from './l06_riverside';
import * as construction from './l07_construction';
import * as oldtown from './l08_oldtown';
import * as commercial from './l09_commercial';
import * as harbor from './l10_harbor';
import * as financial from './l11_financial';
import * as circuit from './l12_circuit';

export const LOCATIONS: [string, LocationModule][] = [
  ['rooftops', rooftops], ['park', park], ['downtown', downtown], ['warehouse', warehouse],
  ['railway', railway], ['riverside', riverside], ['construction', construction], ['oldtown', oldtown],
  ['commercial', commercial], ['harbor', harbor], ['financial', financial], ['circuit', circuit],
];
