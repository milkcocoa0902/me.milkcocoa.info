（。・_・）❯ ffmpeg -ss 3:50:06 -i '/mnt/Chocolate/EPGStation/recorded/2026年12月31日19時20分00秒-第７７回ＮＨＫ紅白歌合戦　司会は芦田愛菜・堺雅人・二宮和也[多][字][双].m2ts' -to 00:07:14 -c:v h264_nvenc -rc vbr -cq 20 -b:v 0 ~/Videos/紅白歌合戦\ 2026年「福山雅治「「邂逅～最愛」こえていこう、愛とともに。」」.mp4
ffmpeg version 8.0.1-3ubuntu2 Copyright (c) 2000-2025 the FFmpeg developers
  built with gcc 15 (Ubuntu 15.2.0-13ubuntu3)
  configuration: --prefix=/usr --extra-version=3ubuntu2 --toolchain=hardened --libdir=/usr/lib/x86_64-linux-gnu --incdir=/usr/include/x86_64-linux-gnu --arch=amd64 --enable-gpl --disable-stripping --disable-pocketsphinx --disable-libcaca --disable-libmfx --disable-omx --enable-gnutls --enable-libaom --enable-libass --enable-libbs2b --enable-libcdio --enable-libcodec2 --enable-libdav1d --enable-libflite --enable-libfontconfig --enable-libfreetype --enable-libfribidi --enable-libglslang --enable-libgme --enable-libgsm --enable-libharfbuzz --enable-libmp3lame --enable-libmysofa --enable-libopenjpeg --enable-libopenmpt --enable-libopus --enable-librubberband --enable-libshine --enable-libsnappy --enable-libsoxr --enable-libspeex --enable-libtheora --enable-libtwolame --enable-libvidstab --enable-libvorbis --enable-libvpx --enable-libwebp --enable-libx265 --enable-libxml2 --enable-libxvid --enable-libzimg --enable-openal --enable-opencl --enable-opengl --disable-sndio --enable-libvpl --enable-libdc1394 --enable-libdrm --enable-libiec61883 --enable-chromaprint --enable-frei0r --enable-ladspa --enable-libbluray --enable-libdvdnav --enable-libdvdread --enable-libjack --enable-libjxl --enable-libpulse --enable-librabbitmq --enable-librist --enable-libsrt --enable-libssh --enable-libsvtav1 --enable-libx264 --enable-libzmq --enable-libzvbi --enable-lv2 --enable-sdl2 --enable-libplacebo --enable-librav1e --enable-librsvg --enable-shared
  libavutil      60.  8.100 / 60.  8.100
  libavcodec     62. 11.100 / 62. 11.100
  libavformat    62.  3.100 / 62.  3.100
  libavdevice    62.  1.100 / 62.  1.100
  libavfilter    11.  4.100 / 11.  4.100
  libswscale      9.  1.100 /  9.  1.100
  libswresample   6.  1.100 /  6.  1.100
[mpeg2video @ 0x55f38537b7c0] Invalid frame dimensions 0x0.
    Last message repeated 13 times
[mpegts @ 0x55f385375f40] start time for stream 4 is not set in estimate_timings_from_pts
[mpegts @ 0x55f385375f40] PES packet size mismatch
[mpegts @ 0x55f385375f40] Packet corrupt (stream = 1, dts = 7586862957).
[mpegts @ 0x55f385375f40] stream 2 : no PTS found at end of file, duration not set
[mpegts @ 0x55f385375f40] Could not find codec parameters for stream 5 (Unknown: none ([13][0][0][0] / 0x000D)): unknown codec
Consider increasing the value for the 'analyzeduration' (0) and 'probesize' (5000000) options
[mpegts @ 0x55f385375f40] Could not find codec parameters for stream 6 (Unknown: none ([13][0][0][0] / 0x000D)): unknown codec
Consider increasing the value for the 'analyzeduration' (0) and 'probesize' (5000000) options
[mpegts @ 0x55f385375f40] Could not find codec parameters for stream 7 (Unknown: none ([13][0][0][0] / 0x000D)): unknown codec
Consider increasing the value for the 'analyzeduration' (0) and 'probesize' (5000000) options
[mpegts @ 0x55f385375f40] Could not find codec parameters for stream 8 (Unknown: none ([13][0][0][0] / 0x000D)): unknown codec
Consider increasing the value for the 'analyzeduration' (0) and 'probesize' (5000000) options
[mpegts @ 0x55f385375f40] Could not find codec parameters for stream 9 (Unknown: none ([13][0][0][0] / 0x000D)): unknown codec
Consider increasing the value for the 'analyzeduration' (0) and 'probesize' (5000000) options
[mpegts @ 0x55f385375f40] Could not find codec parameters for stream 10 (Unknown: none ([13][0][0][0] / 0x000D)): unknown codec
Consider increasing the value for the 'analyzeduration' (0) and 'probesize' (5000000) options
[mpegts @ 0x55f385375f40] Could not find codec parameters for stream 11 (Unknown: none ([13][0][0][0] / 0x000D)): unknown codec
Consider increasing the value for the 'analyzeduration' (0) and 'probesize' (5000000) options
[mpegts @ 0x55f385375f40] PES packet size mismatch
[mpegts @ 0x55f385375f40] Packet corrupt (stream = 1, dts = 7586862957).
[mpegts @ 0x55f385375f40] PES packet size mismatch
[mpegts @ 0x55f385375f40] Packet corrupt (stream = 1, dts = 7586862957).
[mpegts @ 0x55f385375f40] PES packet size mismatch
[mpegts @ 0x55f385375f40] Packet corrupt (stream = 1, dts = 7586862957).
[mpegts @ 0x55f385375f40] PES packet size mismatch
[mpegts @ 0x55f385375f40] Packet corrupt (stream = 1, dts = 7586862957).
[mpegts @ 0x55f385375f40] PES packet size mismatch
[mpegts @ 0x55f385375f40] Packet corrupt (stream = 1, dts = 7586862957).
Input #0, mpegts, from '/mnt/Chocolate/EPGStation/recorded/2026年12月31日19時20分00秒-第７７回ＮＨＫ紅白歌合戦　司会は芦田愛菜・堺雅人・二宮和也[多][字][双].m2ts':
  Duration: 04:25:05.72, start: 68393.175967, bitrate: 16014 kb/s
  Program 40960
    Metadata:
      service_name    : ?NHK?Am9g?1�?Bg:e
      service_provider:
  Stream #0:0[0x100]: Video: mpeg2video (Main) ([2][0][0][0] / 0x0002), yuv420p(tv, bt709, top first), 1440x1080 [SAR 4:3 DAR 16:9], 29.97 fps, 29.97 tbr, 90k tbn, start 68393.406378
    Side data:
      cpb: bitrate max/min/avg: 20000000/0/0 buffer size: 9781248 vbv_delay: N/A
  Stream #0:1[0x110]: Audio: aac (LC) ([15][0][0][0] / 0x000F), 48000 Hz, stereo, fltp, 146 kb/s, start 68393.175967
  Stream #0:2[0x111]: Audio: aac (LC) ([15][0][0][0] / 0x000F), 48000 Hz, stereo, fltp, 140 kb/s, start 68393.175967
  Stream #0:3[0x130]: Subtitle: arib_caption (Profile A) ([6][0][0][0] / 0x0006), start 68394.107433
  Stream #0:4[0x138]: Data: bin_data ([6][0][0][0] / 0x0006), start 68393.175967
  Stream #0:5[0x140]: Unknown: none ([13][0][0][0] / 0x000D), start 68393.175967
  Stream #0:13[0x150]: Unknown: none ([13][0][0][0] / 0x000D)
  Stream #0:6[0x160]: Unknown: none ([13][0][0][0] / 0x000D), start 68393.175967
  Stream #0:7[0x161]: Unknown: none ([13][0][0][0] / 0x000D), start 68393.175967
  Stream #0:8[0x162]: Unknown: none ([13][0][0][0] / 0x000D), start 68393.175967
  Stream #0:9[0x170]: Unknown: none ([13][0][0][0] / 0x000D), start 68393.175967
  Stream #0:10[0x171]: Unknown: none ([13][0][0][0] / 0x000D), start 68393.175967
  Stream #0:11[0x172]: Unknown: none ([13][0][0][0] / 0x000D), start 68393.175967
  Program 40961
    Metadata:
      service_name    : ?NHK?Am9g?2�?Bg:e
      service_provider:
  Program 41344
    Metadata:
      service_name    : ?NHK?7HBS?G�?Bg:e
      service_provider:
  No Program
  Stream #0:12[0x12]: Data: epg, start 68393.175967
File '/home/keita/Videos/紅白歌合戦 2026年「福山雅治「「邂逅～最愛」こえていこう、愛とともに。」」.mp4' already exists. Overwrite? [y/N] y
Stream mapping:
  Stream #0:0 -> #0:0 (mpeg2video (native) -> h264 (h264_nvenc))
  Stream #0:1 -> #0:1 (aac (native) -> aac (native))
Press [q] to stop, [?] for help
Output #0, mp4, to '/home/keita/Videos/紅白歌合戦 2026年「福山雅治「「邂逅～最愛」こえていこう、愛とともに。」」.mp4':
  Metadata:
    encoder         : Lavf62.3.100
  Stream #0:0: Video: h264 (Main) (avc1 / 0x31637661), yuv420p(tv, bt709, top coded first (swapped)), 1440x1080 [SAR 4:3 DAR 16:9], q=2-31, 29.97 fps, 30k tbn
    Metadata:
      encoder         : Lavc62.11.100 h264_nvenc
    Side data:
      cpb: bitrate max/min/avg: 0/0/0 buffer size: 0 vbv_delay: N/A
  Stream #0:1: Audio: aac (LC) (mp4a / 0x6134706D), 48000 Hz, stereo, fltp, 128 kb/s
    Metadata:
      encoder         : Lavc62.11.100 aac
[out#0/mp4 @ 0x55f38539fe40] video:660534KiB audio:6907KiB subtitle:0KiB other streams:0KiB global headers:0KiB muxing overhead: 0.070054%
frame=13004 fps=702 q=23.0 Lsize=  667909KiB time=00:07:13.90 bitrate=12610.1kbits/s speed=23.4x elapsed=0:00:18.51
[aac @ 0x55f385434a40] Qavg: 524.910
