const BEEP_OFFSETS = [0, 0.35, 0.7]
const BEEP_SECONDS = 0.2
const BEEP_HZ = 880
const VOLUME = 0.3
const DRIFT_SECONDS = 0.1

// 가려진 탭에서는 setTimeout이 1분까지 늦어질 수 있어서, 소리를 오디오 장치에 미리 예약한다.
export const createAlarm = () => {
  let audio = null
  let booked = []
  let bookedAt = 0

  const beepAt = (time) => {
    const tone = audio.createOscillator()
    const volume = audio.createGain()
    tone.frequency.value = BEEP_HZ
    volume.gain.value = VOLUME
    tone.connect(volume).connect(audio.destination)
    tone.start(time)
    tone.stop(time + BEEP_SECONDS)
    return tone
  }
  const ring = (seconds) => BEEP_OFFSETS.map((offset) => beepAt(audio.currentTime + seconds + offset))
  const ready = () => audio?.state === 'running'

  const cancel = () => {
    booked.forEach((tone) => tone.stop())
    booked = []
  }
  const schedule = (seconds) => {
    cancel()
    bookedAt = audio.currentTime + seconds
    booked = ring(seconds)
  }

  return {
    ready,
    // 앞서 예약한 소리는 취소한다. ms가 null이거나 이미 지났으면 취소만 한다.
    book: (ms) => {
      if (ms > 0 && ready()) schedule(ms / 1000)
      else cancel()
    },
    // 장치가 늦게 켜지거나 컴퓨터가 잠들면 오디오 시계가 밀린다. 아직 안 울렸으면 다시 맞추고, 시간이 지났으면 바로 울린다.
    keep: (ms) => {
      if (!booked.length || audio.currentTime >= bookedAt) return
      const seconds = Math.max(0, ms / 1000)
      if (Math.abs(audio.currentTime + seconds - bookedAt) > DRIFT_SECONDS) schedule(seconds)
    },
    // 브라우저는 사용자가 화면을 누른 뒤에만 소리를 허락한다.
    unlock: () => {
      audio ??= new AudioContext()
      return audio.resume()
    },
    test: () => { if (ready()) ring(0) },
  }
}
