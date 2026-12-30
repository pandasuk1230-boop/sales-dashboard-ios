import Foundation

/// 리눅스에서 테스트할 때만 쓰는 압축 해제. 아이폰에서는 시스템 기능을 쓴다.
func inflateForTests(_ d: Data, _ size: Int) -> Data? {
    let src = [UInt8](d)
    var pos = 0, buf = 0, cnt = 0, out = [UInt8]()
    out.reserveCapacity(size)
    func bits(_ n: Int) -> Int {
        while cnt < n { buf |= (pos < src.count ? Int(src[pos]) : 0) << cnt; pos += 1; cnt += 8 }
        let v = buf & ((1 << n) - 1); buf >>= n; cnt -= n
        return v
    }
    struct Huff { var count = [Int](repeating: 0, count: 16), sym: [Int] = [] }
    func make(_ l: [Int]) -> Huff {
        var h = Huff()
        for x in l where x > 0 { h.count[x] += 1 }
        for n in 1...15 { for (i, x) in l.enumerated() where x == n { h.sym.append(i) } }
        return h
    }
    func decode(_ h: Huff) -> Int {
        var code = 0, first = 0, index = 0
        for n in 1...15 {
            code |= bits(1)
            let c = h.count[n]
            if code - c < first { return h.sym[index + code - first] }
            index += c; first = (first + c) << 1; code <<= 1
        }
        return -1
    }
    let lb = [3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258], le = [0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0]
    let db = [1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577], de = [0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13]
    var last = false
    while !last {
        last = bits(1) == 1
        let type = bits(2)
        if type == 0 {
            buf = 0; cnt = 0
            let n = Int(src[pos]) | Int(src[pos + 1]) << 8
            out += src[(pos + 4)..<(pos + 4 + n)]; pos += 4 + n
            continue
        }
        var lit: Huff, dist: Huff
        if type == 1 {
            lit = make([Int](repeating: 8, count: 144) + [Int](repeating: 9, count: 112) + [Int](repeating: 7, count: 24) + [Int](repeating: 8, count: 8))
            dist = make([Int](repeating: 5, count: 30))
        } else {
            let nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4
            var cl = [Int](repeating: 0, count: 19)
            for i in 0..<nc { cl[[16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15][i]] = bits(3) }
            let ch = make(cl)
            var l: [Int] = []
            while l.count < nl + nd {
                let s = decode(ch)
                if s < 0 { return nil }
                if s < 16 { l.append(s) }
                else if s == 16 { l += [Int](repeating: l.last ?? 0, count: 3 + bits(2)) }
                else { l += [Int](repeating: 0, count: s == 17 ? 3 + bits(3) : 11 + bits(7)) }
            }
            lit = make(Array(l[..<nl])); dist = make(Array(l[nl...]))
        }
        while true {
            let s = decode(lit)
            if s < 0 { return nil }
            if s == 256 { break }
            if s < 256 { out.append(UInt8(s)); continue }
            let n = lb[s - 257] + bits(le[s - 257]), k = decode(dist), off = db[k] + bits(de[k])
            for _ in 0..<n { out.append(out[out.count - off]) }
        }
    }
    return Data(out)
}
