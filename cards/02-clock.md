# Midnight containment: unwrap relative to the asset

For 30000/1001 drop-frame source with HH:MM:SS;FF labels, count positions at nominal 30, not rounded elapsed seconds. At second zero of minutes not divisible by ten, labels ;00 and ;01 do not exist. Frames are not discarded. 00:00:59;29 is followed by 00:01:00;02; 00:09:59;29 is followed by 00:10:00;00.

Let M = 60*hour + minute. Position = (60*M + second)*30 + FF - 2*(M - floor(M/10)). A label cycle is 2,589,408 positions. Offset is (edit position minus asset position) modulo that cycle, always nonnegative. Use positive lengths smaller than one cycle. Never take an absolute difference.

Compare half-open spans: offset plus consumed frames may equal, but cannot exceed, asset length. For a 12-frame original beginning 23:59:59;24, a two-frame use at 00:00:00;04 lands at [10,12) and fits exactly. Three frames would not. No date, timezone or time of day is inferred.
