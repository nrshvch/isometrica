/* global AudioWorkletProcessor, registerProcessor, sampleRate */
/**
 * A car's engine, live on the audio thread (shared/gen/motors): mono, its
 * rpm and load as the node's parameters, set from the car's speed by
 * soundman's gearbox; levelled as it pulls. Told "stop", it is done.
 * See packages/isometrica-view/.claude/skills/sound/in-game.md (Cars).
 */
import { seeded } from "isometrica/shared/gen/dsp";
import { MOTORS, motor, pulls } from "isometrica/shared/gen/motors";

class MotorProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: "rpm", defaultValue: 800, minValue: 100, maxValue: 6000 },
      { name: "load", defaultValue: 0.12, minValue: 0, maxValue: 1 },
    ].map(function (p) {
      return Object.assign({ automationRate: "k-rate" }, p);
    });
  }

  constructor(options) {
    super();

    var o = options.processorOptions,
      self = this;

    this.run = motor(seeded(o.seed), sampleRate, MOTORS[o.motor]);
    this.done = false;
    this.port.onmessage = function (e) {
      if (e.data === "stop") self.done = true;
    };
  }

  process(inputs, outputs, params) {
    var out = outputs[0][0],
      rpm = params.rpm[0],
      load = params.load[0],
      k = pulls(load);

    if (this.done) return false;

    for (var i = 0; i < out.length; i++) out[i] = this.run(rpm, load) * k;

    return true;
  }
}

registerProcessor("motor", MotorProcessor);
