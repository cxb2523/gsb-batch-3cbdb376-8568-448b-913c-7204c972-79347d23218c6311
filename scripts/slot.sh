#!/bin/sh
# Bounds concurrent background compiles by this Mac's actual RAM and CPU cores so parallel
# worktrees never swap-freeze the machine (a single goop-core rustc peaks near 6 GB RSS), while
# keeping interactive previews unblocked:
#
# - Background builds (agents, check.sh, cargo): slot count and jobs derived from hw.memsize and
#   hw.ncpu (override with GOOP_BUILD_SLOTS), run at nice 10, leaving CPU headroom for the desktop.
# - Interactive (GOOP_SLOT_INTERACTIVE=1, used by live.sh / ggui): its own `interactive` lane at
#   normal priority, never blocked behind background agent checks.
# - Yielding (GOOP_SLOT_YIELD=1, used by warm.sh): waits until all slots are idle.
#
# A command already inside a slot (GOOP_IN_SLOT=1) runs directly so slotted scripts can nest.
#   sh scripts/slot.sh <command> [argument…]
set -u
# Build slots coordinate this Mac; other hosts use Cargo's native job limit.
[ "$(uname -s)" = Darwin ] || exec "$@"
[ "${GOOP_IN_SLOT:-}" = 1 ] && exec "$@"
slots="$(getconf DARWIN_USER_TEMP_DIR 2>/dev/null || echo /tmp/)goop-build-slots"
mkdir -p "$slots"

# Match project.yml's macOS deployment target so standalone slotted Cargo commands share
# target/debug/ with Xcode builds instead of compiling a second dependency graph.
repo_root=$(cd "$(dirname "$0")/.." && pwd)
if [ -z "${MACOSX_DEPLOYMENT_TARGET:-}" ] && [ -f "$repo_root/project.yml" ]; then
    target=$(sed -n 's/^ *macOS: "\(.*\)"$/\1/p' "$repo_root/project.yml" | head -1)
    [ -z "$target" ] || export MACOSX_DEPLOYMENT_TARGET="$target"
fi

cores=$(sysctl -n hw.ncpu 2>/dev/null || nproc 2>/dev/null || echo 8)
ram_bytes=$(sysctl -n hw.memsize 2>/dev/null || echo 17179869184)
ram_gb=$((ram_bytes / 1073741824))

# Reserve ~10 GB for macOS, apps and Goop; budget ~8 GB peak per concurrent Rust/Xcode build.
if [ -n "${GOOP_BUILD_SLOTS:-}" ]; then
    bg_slots=$GOOP_BUILD_SLOTS
else
    by_ram=$(((ram_gb - 10) / 8))
    by_cores=$((cores / 3))
    bg_slots=$by_ram
    [ "$by_cores" -lt "$bg_slots" ] && bg_slots=$by_cores
fi
case "$bg_slots" in '' | *[!0-9]*) bg_slots=1 ;; esac
[ "$bg_slots" -lt 1 ] && bg_slots=1
[ "$bg_slots" -gt 8 ] && bg_slots=8

bg_pool=""
i=1
while [ "$i" -le "$bg_slots" ]; do
    bg_pool="${bg_pool:+$bg_pool }bg-$i"
    i=$((i + 1))
done

export GOOP_IN_SLOT=1
if [ "${GOOP_SLOT_INTERACTIVE:-}" = 1 ]; then
    jobs=$((cores - 2))
    [ "$jobs" -lt 2 ] && jobs=2
    export CARGO_BUILD_JOBS=$jobs
    nice_val=0
    pool="interactive"
else
    busy=0
    for s in $bg_pool interactive; do
        lockf -k -s -t 0 "$slots/$s" true 2>/dev/null || busy=$((busy + 1))
    done
    active=$((busy + 1))
    [ "$active" -gt "$bg_slots" ] && active=$bg_slots
    jobs=$(((cores - 2) / active))
    [ "$jobs" -lt 2 ] && jobs=2
    export CARGO_BUILD_JOBS=$jobs
    nice_val=10
    pool="$bg_pool"
fi

# lockf exits 75 when a slot is taken, as a command can too: the command removes this file as it
# starts, so a 75 with the file still there means the slot was busy.
waiting=$(mktemp)
trap 'rm -f "$waiting"' EXIT

describe_holders() {
    now=$(date +%s)
    out=""
    for s in "$@"; do
        # Skip slots that are currently free so stale info files never misreport an idle slot.
        if lockf -k -s -t 0 "$slots/$s" true 2>/dev/null; then
            continue
        fi
        if [ -f "$slots/$s.info" ]; then
            IFS='|' read -r ts who cmd <"$slots/$s.info" 2>/dev/null || true
            age=$((now - ${ts:-$now}))
            out="${out:+$out, }$s: ${who:-?} ${cmd:-?} (${age}s)"
        else
            out="${out:+$out, }$s: busy"
        fi
    done
    printf '%s' "${out:-busy}"
}

run_in_slot() {
    slot_name=$1
    shift
    info="$slots/$slot_name.info"
    meta="$(date +%s)|$(basename "$PWD")|$1 ${2:-}"
    # shellcheck disable=SC2016 # the inner shell expands its positional parameters
    lockf -k -s -t 0 "$slots/$slot_name" sh -c '
        rm -f "$1"
        INFO=$3
        printf "%s\n" "$2" >"$INFO"
        n=$4
        shift 4
        if [ "$n" -gt 0 ]; then
            nice -n "$n" "$@" &
        else
            "$@" &
        fi
        child=$!
        trap '\''kill "$child" 2>/dev/null || true; rm -f "$INFO"'\'' INT TERM
        trap '\''rm -f "$INFO"'\'' EXIT
        wait "$child"
    ' sh "$waiting" "$meta" "$info" "$nice_val" "$@"
}

all_free() {
    for s in $bg_pool interactive; do
        lockf -k -s -t 0 "$slots/$s" true || return 1
    done
    return 0
}

said=""
if [ "${GOOP_SLOT_YIELD:-}" = 1 ]; then
    until all_free; do
        [ -n "$said" ] || echo "slot: yielding to active builds ($(describe_holders $bg_pool interactive))" >&2
        said=1
        sleep 1
    done
    said=""
fi

while :; do
    for slot in $pool; do
        run_in_slot "$slot" "$@"
        code=$?
        [ "$code" -eq 75 ] && [ -e "$waiting" ] || exit "$code"
    done
    [ -n "$said" ] || echo "slot: waiting ($(describe_holders $pool))" >&2
    said=1
    sleep 1
done
