import { simulate, catchment } from "./core/demand.mjs";
let data;
self.onmessage = ({ data: m }) => {
  data = m.data || data;
  const zones = catchment(m.pack.stations, data);
  self.postMessage({ id: m.id, result: simulate(m.pack, zones) });
};
