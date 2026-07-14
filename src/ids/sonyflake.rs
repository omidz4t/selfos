//! Sonyflake-style 64-bit ID generator (39-bit time, 16-bit machine, 8-bit sequence).

use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

/// Sonyflake epoch: 2010-11-04 01:42:54 UTC in milliseconds.
const EPOCH_MS: i64 = 1_288_834_974_657;
const MAX_SEQUENCE: u16 = 255;

struct GeneratorState {
    last_tick: i64,
    sequence: u16,
}

pub struct Sonyflake {
    machine_id: u16,
    state: Mutex<GeneratorState>,
}

impl Sonyflake {
    pub fn new(machine_id: u16) -> Self {
        Self {
            machine_id,
            state: Mutex::new(GeneratorState {
                last_tick: -1,
                sequence: 0,
            }),
        }
    }

    pub fn next_id(&self) -> u64 {
        let mut state = self.state.lock().expect("sonyflake mutex poisoned");
        let now_ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("system clock before unix epoch")
            .as_millis() as i64;
        let tick = (now_ms - EPOCH_MS) / 10;
        if tick == state.last_tick {
            state.sequence = (state.sequence + 1) % (MAX_SEQUENCE + 1);
            if state.sequence == 0 {
                // Sequence exhausted for this 10ms bucket; spin until the next tick.
                loop {
                    let next_ms = SystemTime::now()
                        .duration_since(UNIX_EPOCH)
                        .expect("system clock before unix epoch")
                        .as_millis() as i64;
                    let next_tick = (next_ms - EPOCH_MS) / 10;
                    if next_tick > tick {
                        state.last_tick = next_tick;
                        state.sequence = 0;
                        break;
                    }
                }
            }
        } else {
            state.last_tick = tick;
            state.sequence = 0;
        }

        let time_bits = (state.last_tick as u64) << 24;
        let machine_bits = (u64::from(self.machine_id)) << 8;
        let sequence_bits = u64::from(state.sequence);
        time_bits | machine_bits | sequence_bits
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn generates_unique_ids() {
        let gen = Sonyflake::new(42);
        let a = gen.next_id();
        let b = gen.next_id();
        assert_ne!(a, b);
    }

    #[test]
    fn ids_are_monotonic_within_generator() {
        let gen = Sonyflake::new(7);
        let mut previous = gen.next_id();
        for _ in 0..32 {
            let next = gen.next_id();
            assert!(next > previous);
            previous = next;
        }
    }

    #[test]
    fn machine_id_is_embedded_in_output() {
        let gen = Sonyflake::new(0xABCD);
        let id = gen.next_id();
        let machine_bits = (id >> 8) & 0xFFFF;
        assert_eq!(machine_bits, 0xABCD);
    }
}
