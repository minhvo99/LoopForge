const conversations = [
  {
    id: "home",
    title: "Cải thiện trang chủ của không gian làm việc",
    steps: ["Tổ chức phân cấp không gian làm việc", "Thống nhất kích thước thanh bên", "Hoàn thành các mục chấp nhận tương tác"],
    messages: [
      ["user", "Tham khảo Grasp trên trang chủ, giữ lại các chức năng kinh doanh ban đầu và sắp xếp tương tác giữa thanh bên và nút với nhau."],
      ["assistant", "Đầu tiên tôi chia khu vực làm việc thành các lối vào chung, khu vực điều hướng phiên và khu vực nội dung. Thanh nhập vẫn có kích thước 56px và thanh bên phiên là 304px, sử dụng nền trắng, trạng thái lựa chọn màu xám nhạt và đường viền mỏng. Các tính năng cần được giữ lại đã được sắp xếp: lựa chọn dự án và mô hình, tệp tham chiếu, tìm kiếm phiên, lưu trữ và đổi tên. Biểu tượng sẽ phát hoạt ảnh riêng và thân nút vẫn giữ nguyên."],
      ["user", "Đặt máy thiết lập và máy thực thi cạnh nhau, không chiếm 2 lối vào."],
      ["assistant", "Cổng vào đã được gộp vào phần cài đặt, nhấn Default để vào Cài đặt cá nhân; máy thực thi vẫn có thể được mở từ danh sách cài đặt. Nhấp vào bánh răng một lần nữa để quay lại trang chủ và nút bên cạnh tiêu đề được sử dụng để thu gọn điều hướng cài đặt. **Xong**: Kích thước thanh bên, hợp nhất mục nhập, màu đường viền và di chuột. **Cần xác nhận**: Hiệu ứng lược bỏ tiêu đề hội thoại dài và không gian đọc sau khi mở rộng thanh bên trên màn hình hẹp. Sau khi xác nhận, bạn có thể kết thúc vòng điều chỉnh trang chủ này."],
    ],
  },
  {
    id: "release",
    title: "Sắp xếp danh sách phát hành và các hạng mục nghiệm thu tuần này",
    steps: ["Tổng hợp những thay đổi trong tuần này", "Kiểm tra người phụ trách và nghiệm thu đồ vật", "Tổ chức chặn phát hành"],
    messages: [
      ["user", "Giúp tôi sắp xếp nội dung sẽ phát hành trong tuần này và liệt kê theo người phụ trách và trạng thái chấp nhận."],
      ["assistant", "Phạm vi phát hành tuần này được chia thành ba mục: | Nội dung | Người phụ trách | Tình trạng chấp nhận | --- | --- | --- | | Trạng thái đăng nhập được khôi phục | Lâm Nhạc | Máy tính để bàn đã qua, thiết bị di động được trả lại | | Thông báo hoàn thành nhiệm vụ | Trần Mặc | Chuyển đổi mặc định được xác nhận |"],
      ["user", "Trước tiên hãy liệt kê riêng các mục chặn và cung cấp cho tôi trình tự tiến triển."],
      ["assistant", "Hiện có hai khối xuất bản: 1. **Khôi phục đăng nhập trên thiết bị di động**: Lin Yue đã hoàn thành kết quả hồi quy của việc làm mới và mở lại trang trong Safari. 2. **Tùy chọn mặc định thông báo**: Chen Mo xác nhận những thông báo nào được bật theo mặc định cho người dùng mới để tránh bị nhắc lại sau khi lên mạng. Bạn nên hoàn thành quá trình hồi quy thiết bị đầu cuối di động trước, sau đó xác nhận bản sao thông báo và các giá trị mặc định, cuối cùng chạy quy trình chấp nhận bản phát hành thống nhất. Việc tìm kiếm dự án đã được thông qua và bạn có thể trực tiếp vào danh sách phát hành mà không cần chờ thử nghiệm bổ sung."],
    ],
  },
  {
    id: "flow",
    title: "Quy trình hợp tác từ phân tích yêu cầu thiết kế đến thử nghiệm",
    steps: ["Làm rõ đầu vào và đầu ra của giai đoạn", "Hoàn thành các nút xác nhận thủ công", "Tổ chức đường dẫn rollback test"],
    messages: [
      ["user", "Nếu tôi muốn kết nối phân tích, phát triển và thử nghiệm yêu cầu, trước tiên hãy giúp tôi thiết kế quy trình cộng tác."],
      ["assistant", "Khuyến nghị mỗi giai đoạn chỉ thúc đẩy một kết quả rõ ràng: - **Làm rõ yêu cầu**: Mục tiêu, phạm vi và tiêu chí chấp nhận. - **Rà soát chương trình**: Kế hoạch thực hiện, tác động và rủi ro chính. - **Phát triển và triển khai**: Thay đổi mã và hồ sơ tự kiểm tra. - **Chấp nhận thử nghiệm**: Kết quả hồi quy và các vấn đề còn tồn tại. Quay lại quá trình phát triển khi các thử nghiệm không thành công, dẫn đến việc phân phối với các vấn đề chưa được giải quyết."],
      ["user", "Thêm xác nhận thủ công trước khi phát triển và có thể quay lại nếu kiểm tra thất bại."],
      ["assistant", "Xác nhận thủ công được đặt sau khi xem xét kế hoạch. Biểu đồ luồng như sau: ```mermaid filename=Biểu đồ quy trình cộng tác yêu cầu.mmd TD A[Làm rõ yêu cầu] --> B[Đánh giá chương trình] B --> C{Xác nhận thủ công} C -->|Đạt| Các lý do và hạng mục cần sửa chữa được ghi lại cho mỗi lần khôi phục và các xác nhận đã được thông qua vẫn được giữ lại. Quá trình hiện tại đã được hoàn thành. Tiếp theo, chúng ta cần xác nhận ai chịu trách nhiệm xác nhận thủ công và người chấp nhận cuối cùng của giai đoạn thử nghiệm."],
    ],
  },
  {
    id: "mobile",
    title: "Kiểm tra bố cục và trải nghiệm vận hành của thiết bị đầu cuối di động",
    steps: ["Kiểm tra phân bổ không gian màn hình hẹp", "Phân loại vấn đề tắc nghẽn ở vùng đầu vào", "Liệt kê các đường dẫn chấp nhận thiết bị đầu cuối di động"],
    messages: [
      ["user", "Xem nơi điện thoại di động vẫn cần được tối ưu hóa, đặc biệt là thanh bên và hộp nhập liệu."],
      ["assistant", "Ba điều cần được ưu tiên trên màn hình hẹp: 1. Che khu vực nội dung khi thanh bên được mở và khôi phục toàn bộ chiều rộng đọc khi đóng. 2. Tiêu đề dài chỉ chiếm một dòng và vẫn có thể nhấp vào nhiều thao tác khác. 3. Hộp nhập tăng theo nội dung nhưng vẫn giữ nguyên vị trí của nút chọn mẫu và gửi. Vòng này đầu tiên bao gồm hai chiều rộng phổ biến là 390px và 430px."],
      ["user", "Trước tiên hãy giải quyết vấn đề thanh bên chiếm quá nhiều dung lượng, sau đó kiểm tra cửa sổ bật lên của bàn phím."],
      ["assistant", "Thanh bên được thay đổi thành mở rộng lớp phủ và không có cột trống nào được đặt trước sau khi đóng; bảng cài đặt áp dụng cùng một phương pháp mở rộng và thu gọn. **Tiến trình hiện tại**: Chiều rộng điều hướng và xử lý tiêu đề dài đã được sắp xếp. **Bước tiếp theo**: Kiểm tra trên điện thoại di động xem hộp nhập liệu có hiển thị sau khi bàn phím bật lên hay không, nút gửi có bị che hay không và liệu tiêu điểm có thể quay lại khu vực nhập liệu sau khi đóng thanh bên hay không. Bố cục màn hình tiếp tục duy trì không gian làm việc nhiều cột ban đầu."],
    ],
  },
  {
    id: "search",
    title: "Thêm tìm kiếm và lọc vào danh sách dự án",
    messages: [
      ["user", "Ngày càng có nhiều dự án. Thêm tìm kiếm vào danh sách và lọc theo các dự án tôi đã tham gia."],
      ["assistant", "Tìm kiếm theo tên dự án và hồ sơ, bộ lọc để cung cấp tất cả các dự án và dự án tôi đã tham gia. Cả hai có thể được sử dụng kết hợp và các thuật ngữ tìm kiếm được giữ lại sau khi chuyển bộ lọc. Khi không có kết quả, các điều kiện hiện tại sẽ được hiển thị và mục tìm kiếm sẽ bị xóa; khi không có dự án nào thì hoạt động ban đầu của dự án mới được giữ lại."],
      ["user", "Xử lý cả khoảng trắng và chữ hoa, chữ thường trong dữ liệu nhập; khi đổi bộ lọc, đừng chuyển về trang khác."],
      ["assistant", "Khoảng trống ở đầu và cuối cũng như sự khác biệt về kiểu chữ đã được đưa vào quy tắc so khớp. Tìm kiếm và lọc chỉ cập nhật danh sách hiện tại và vị trí trang vẫn ổn định. Chấp nhận bao gồm tên tiếng Trung, chữ hoa và chữ thường tiếng Anh, khoảng trắng thuần túy, không có kết quả và sàng lọc kết hợp. Kết quả như mong đợi và các chi tiết dự án ban đầu, các cổng thông tin tạo mới và quản lý thành viên vẫn tiếp tục có sẵn."],
    ],
  },
  {
    id: "settings",
    title: "Hợp nhất cấu hình cá nhân và cài đặt không gian làm việc",
    messages: [
      ["user", "Việc tách biệt cấu hình cá nhân và cấu hình không gian làm việc hơi khó hiểu và chúng được hợp nhất thành một lối vào cài đặt."],
      ["assistant", "Cài đặt có thể được sử dụng làm lối vào thống nhất, với Cài đặt cá nhân được hiển thị theo mặc định và sau đó được nhóm theo nội dung quản lý: - Cài đặt cá nhân và giao diện không gian làm việc - Cấu hình dự án và quản lý Bot - Quy trình, vai trò và tài sản năng lực - Máy thực thi và môi trường vận hành Biểu mẫu cấu hình ban đầu vẫn giữ nguyên cách lưu ban đầu và điều hướng chỉ chịu trách nhiệm tổ chức lối vào."],
      ["user", "Nhập cài đặt cấu hình cá nhân mặc định và nhấp lại vào bánh răng để quay lại trang chủ."],
      ["assistant", "Đã được sắp xếp theo tương tác này: nhấp vào bánh răng lần đầu tiên để mở Cài đặt cá nhân; nhấp lại vào cài đặt để quay lại trang chủ. Nút bên cạnh tiêu đề chỉ thu gọn điều hướng cài đặt và giữ lại trang cấu hình hiện tại. Ba đường dẫn Cài đặt cá nhân, cấu hình dự án và máy thực thi đã được kiểm tra. Nhấp vào thiết bị toàn cầu có thể quay lại trang chủ; thanh bên phiên vẫn giữ trạng thái mở rộng."],
    ],
  },
  {
    id: "icons",
    title: "Làm cho biểu tượng hoạt hình tự nhiên hơn",
    messages: [
      ["user", "Không nhảy lên nhảy xuống khi di chuột vào nút, cứ để biểu tượng tự phát hoạt ảnh."],
      ["assistant", "Sự dịch chuyển và chia tỷ lệ của thân nút sẽ bị loại bỏ, trong khi hoạt ảnh của các nét bên trong của biểu tượng sẽ được giữ lại. Phản hồi di chuột chủ yếu được phản ánh thông qua màu nền xám nhạt và khuếch tán điểm rơi, đồng thời sử dụng màu xám ổn định hơn ở trạng thái đã chọn. Phản hồi cũng được cung cấp khi bàn phím được tập trung và các cài đặt hệ thống giảm hiệu ứng động sẽ rút ngắn quá trình chuyển đổi."],
      ["user", "Các cuộc hội thoại mới sẽ không nổi, đồng thời các cài đặt và biểu tượng điều hướng phải được thống nhất."],
      ["assistant", "Bóng nổi của nút hội thoại mới đã bị loại bỏ và các cổng điều hướng và cài đặt sử dụng cùng một bộ màu trung tính. Biểu tượng có thể phát hoạt ảnh bên trong và đường viền nút cũng như vị trí văn bản vẫn cố định. Di chuột, tiêu điểm bàn phím, nhấp vào màn hình cảm ứng và trạng thái tắt đã được kiểm tra và chuyển động ra vào liên tục sẽ không gây ra hiện tượng giật bố cục. Vòng phân loại tương tác này có thể được chấp nhận."],
    ],
  },
  {
    id: "review",
    title: "Sắp xếp các vấn đề đang chờ xử lý trong quá trình xem xét mã",
    messages: [
      ["user", "Sắp xếp các bình luận đánh giá, xử lý các vấn đề ảnh hưởng đến việc sử dụng trước và đưa ra gợi ý về phong cách sau."],
      ["assistant", "Các ý kiến ​​đánh giá được chia thành ba nhóm: | Ưu tiên | Vấn đề | Phương pháp xử lý | --- | --- | --- | | Cao | Kế thừa các điều kiện lọc cũ sau khi chuyển đổi dự án | Đặt lại trạng thái danh sách khi chuyển đổi | | Trung bình | Trang kết quả trống thiếu mục khôi phục | Thêm các thao tác điều kiện thanh toán bù trừ |"],
      ["user", "Sau khi xử lý hai mục đầu tiên, hãy kiểm tra lại xem lựa chọn của người dùng đã bị loại bỏ hay chưa."],
      ["assistant", "Hai mục đầu tiên đã được sắp xếp và kết quả hồi quy như sau: - Việc chuyển đổi dự án sẽ loại bỏ các điều kiện lọc không áp dụng được và dữ liệu dự án cũ sẽ không tiếp tục được hiển thị. - Trên trang kết quả trống, bạn có thể xóa các điều kiện bằng một cú nhấp chuột và quay lại danh sách đầy đủ. - Giao diện mô hình và không gian làm việc mà người dùng đã chọn không bị ghi đè khi làm mới danh sách. Các điều chỉnh khoảng cách còn lại đã được ghi lại riêng biệt và có thể được xử lý cùng với vòng sắp xếp giao diện tiếp theo."],
    ],
  },
  {
    id: "docs",
    title: "Hoàn thiện hồ sơ giới thiệu dự án cho đồng nghiệp mới",
    messages: [
      ["user", "Khi một đồng nghiệp mới đến lần đầu tiên và không biết bắt đầu từ đâu, anh ấy cần phải lập một tài liệu bắt đầu dự án."],
      ["assistant", "Tài liệu sẽ được viết xung quanh lần hoàn thành hợp tác đầu tiên: tham gia dự án, kiểm tra Cài đặt cá nhân, chọn mẫu, bắt đầu cuộc trò chuyện, xem sản phẩm và xác nhận bàn giao. Chi tiết cài đặt được đặt riêng trong phần môi trường phát triển để tránh làm lộn xộn màn hình đầu tiên với các mục cấu hình. Khi gặp trường hợp không đủ quyền, bạn nên yêu cầu người đứng đầu dự án xác nhận."],
      ["user", "Viết đường dẫn thao tác ngắn nhất và bổ sung các vấn đề thường gặp."],
      ["assistant", "Tài liệu bắt đầu đã được sắp xếp: ```markdown filename=Project Getting Started Guide.md # Project Getting Started Guide ## Hoàn thành cộng tác lần đầu tiên 1. Tìm dự án nhóm trong danh sách dự án và xác nhận rằng bạn đã tham gia. 2. Mở Cài đặt và kiểm tra thông tin xác thực của mẫu trong Cài đặt cá nhân. 3. Quay lại không gian làm việc và chọn dự án và mô hình. 4. Tạo hộp thoại mới để mô tả mục tiêu, ràng buộc và tiêu chí chấp nhận. 5. Xem tài liệu và sơ đồ quy trình trên bảng sản phẩm và xác nhận bước tiếp theo. ## Câu hỏi thường gặp - Không thể xem dự án: Yêu cầu trưởng dự án kiểm tra quyền của thành viên. - Không thể gửi tin nhắn: Kiểm tra thông tin xác thực của model và kết nối mạng. - Không chắc chắn về cách gửi yêu cầu: trước tiên hãy viết vấn đề cần giải quyết, sau đó thêm các tình huống sử dụng. ## Kiểm tra trước khi bàn giao - liệu các điều kiện chấp nhận có đầy đủ hay không. - Xác định rõ người chịu trách nhiệm các vấn đề còn lại. - Liệu hiện vật có thể được lấy ra từ phiên làm việc hay không. ``` Con đường ngắn nhất và các câu hỏi thường gặp đã được hoàn thành, nội dung có thể được giao cho đồng nghiệp mới hướng dẫn từng bước; các bản cập nhật tiếp theo sẽ được tiếp tục dựa trên các điểm bị mắc kẹt thực tế."],
    ],
  },
  {
    id: "runners",
    title: "Kiểm tra trạng thái kết nối của máy thực thi",
    messages: [
      ["user", "Máy thực thi thỉnh thoảng hiển thị offline. Vui lòng sắp xếp trình tự khắc phục sự cố trước."],
      ["assistant", "Bạn nên khắc phục sự cố ở bốn cấp độ: nhịp tim, mạng, thông tin xác thực và phiên bản: 1. Kiểm tra nhịp tim mới nhất và phân biệt giữa độ trễ ngắn và ngoại tuyến liên tục. 2. Xác nhận rằng quy trình dịch vụ được kết nối với mạng trên máy thực thi. 3. Kiểm tra xem thông tin đăng nhập kết nối đã hết hạn hay bị thu hồi hay chưa. 4. Kiểm tra phiên bản máy khách theo yêu cầu của bảng điều khiển. Ghi lại tác vụ hiện tại trước khi khắc phục sự cố để tránh mất ngữ cảnh khi kết nối lại."],
      ["user", "Ghi rõ sự khác nhau giữa offline và bận để dễ phán đoán khi làm nhiệm vụ."],
      ["assistant", "Mô tả trạng thái đã hoàn thành: - **Online Idle**: Nhịp tim bình thường và có thể nhận nhiệm vụ mới. - **Bận trực tuyến**: Nhịp tim bình thường và các tác vụ hiện có đang được xử lý. - **Ngoại tuyến**: Nhịp tim vượt quá ngưỡng và cần kiểm tra lại quá trình cũng như kết nối. Trình tự khắc phục sự cố và mô tả trạng thái đã được sắp xếp. Nếu máy bận thì trước tiên hãy kiểm tra tác vụ hiện tại, nếu liên tục offline thì hãy kiểm tra dịch vụ. Công việc đang diễn ra sẽ không bị gián đoạn trực tiếp vì trạng thái danh sách."],
    ],
  },
  {
    id: "notify",
    title: "Thông báo tin nhắn sau khi hoàn thành nhiệm vụ tối ưu hóa",
    messages: [
      ["user", "Có quá nhiều tin nhắn sau khi tác vụ hoàn thành. Thành công, thất bại và các tình huống yêu cầu xác nhận của tôi sẽ được xử lý riêng."],
      ["assistant", "Các đề xuất được phân lớp tùy theo nhu cầu thực hiện của bạn: - Hoàn thành thông thường: được tóm tắt trên không gian làm việc, không có lời nhắc nào bật lên nhiều lần. - Lỗi thực thi: giữ nguyên lý do lỗi và xử lý lại mục nhập. - Chờ xác nhận: làm rõ những gì cần xác nhận và bước tiếp theo. Các cập nhật trạng thái của cùng một tác vụ được hợp nhất để tránh coi các thông báo quá trình là nhiều thông báo mới."],
      ["user", "Đợi xác nhận để bạn luôn có thể lấy lại và không bị mất sau khi đọc."],
      ["assistant", "Các quy tắc thông báo đã được hoàn thành: Đọc sẽ chỉ thay đổi trạng thái đọc và sẽ không xóa các mục cần xác nhận; nó sẽ bị ẩn khỏi danh sách việc cần làm sau khi xác nhận hoàn tất và lịch sử vẫn có thể được xem. Quá trình chấp nhận bao gồm bốn đường dẫn: hoàn thành bình thường, lỗi liên tục, sự kiện lặp lại và mở lại sau khi đọc. Kết luận là số lượng lời nhắc có thể được hội tụ trong khi vẫn giữ được quyền truy cập hoàn toàn vào việc xử lý lỗi và xác nhận thủ công."],
    ],
  },
  {
    id: "summary",
    title: "Sắp xếp hồ sơ bàn giao của lần lặp này",
    messages: [
      ["user", "Tổ chức đợt điều chỉnh này thành hồ sơ bàn giao, giải thích những gì đã thay đổi và những gì còn phải làm."],
      ["assistant", "Vòng này có thể được chia thành ba phần: khả năng điều hướng, tương tác và cộng tác. Biên bản bàn giao sẽ lưu giữ đồng thời kết quả nghiệm thu và các vấn đề tiếp theo để có thể xử lý trực tiếp ở lần lặp tiếp theo. Điều quan trọng cần lưu ý là các chức năng ban đầu vẫn có thể truy cập được sau khi cổng được hợp nhất và việc rút lại thanh bên sẽ không ảnh hưởng đến phiên hoặc trang cấu hình hiện tại."],
      ["user", "Thêm kết quả xác minh và người phụ trách theo dõi để nội dung ngắn gọn."],
      ["assistant", "Bản ghi phân phối đã được sắp xếp: ```markdown filename=Bản ghi phân phối lặp lại.md # Vòng phân phối này ## Đã hoàn thành - Thống nhất không gian làm việc và đặt chiều rộng, đường viền và màu lựa chọn của điều hướng. - Hợp nhất Cài đặt cá nhân, quản lý không gian làm việc và nhập máy thực thi. - Điều chỉnh hoạt ảnh biểu tượng và chuyển đổi nút để giữ vị trí điều khiển ổn định. - Hoàn thành vòng lặp hoạt động tìm kiếm phiên, lưu trữ và xem sản phẩm. ## Kết quả xác minh - Đã vượt qua các đường dẫn điều hướng chính của máy tính để bàn và thiết bị đầu cuối di động. - Đặt thu gọn và mở rộng để giữ trang hiện tại. - Nội dung buổi học, lựa chọn mô hình và bối cảnh dự án vẫn nhất quán. ## Vấn đề tiếp theo - Lin Yue: Bổ sung bản ghi thao tác khi bàn phím điện thoại di động bật lên. - Chen Mo: Thu thập phản hồi từ người dùng lần đầu và xác nhận bản sao mô tả. ``` Các hạng mục đã hoàn thành của vòng này và những người chịu trách nhiệm tiếp theo đã được phân biệt, có thể dùng làm cơ sở cho việc bàn giao lặp lại."],
    ],
  },
];

export function createLocalConversations(user, model) {
  const now = Date.now();
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const elapsedToday = now - today.getTime();
  const userId = user?.id ?? 0;
  const authorName = user?.chineseName || user?.loginName || "Tôi";
  return conversations.map((fixture, index) => {
    const updated = index < 6
      ? today.getTime() + elapsedToday * (12 - index) / 12
      : yesterday.getTime() + (today.getTime() - yesterday.getTime()) * (18 - index) / 24;
    const gap = index < 6 ? Math.min(90_000, elapsedToday / 48) : 90_000;
    const created = updated - (fixture.messages.length - 1) * gap;
    return {
      id: `local-preview-${fixture.id}`,
      local: true,
      title: fixture.title,
      userId,
      projectId: "",
      model: model || "",
      archived: false,
      readOnly: false,
      participants: [{ id: userId, name: authorName }],
      generationStatus: "completed",
      createdAt: new Date(created).toISOString(),
      updatedAt: new Date(updated).toISOString(),
      messages: fixture.messages.map(([role, content], messageIndex) => ({
        role,
        content,
        createdAt: new Date(created + messageIndex * gap).toISOString(),
        ...(role === "user" ? { authorId: userId, authorName } : {}),
        ...(role === "assistant" && messageIndex === 1 && fixture.steps ? {
          activity: fixture.steps.map((text, stepIndex) => ({
            kind: "status",
            text,
            at: new Date(created + gap * (0.2 + stepIndex * 0.2)).toISOString(),
          })),
        } : {}),
      })),
    };
  });
}
